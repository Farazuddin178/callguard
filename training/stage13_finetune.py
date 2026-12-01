"""Fine-tune the top BERT layers of the pinned quantized encoders on CPU."""

from copy import deepcopy
from dataclasses import dataclass
from math import log, sqrt
from time import perf_counter

import numpy as np
import onnx
from onnx import helper, numpy_helper
import onnxruntime as ort
import torch
from torch import nn
from torch.nn import functional as F

from stage13_bundle import CONFIG


@dataclass
class LinearWeights:
    weight: str
    scale: str
    zero: str


def weight_only_graph(model):
    """Preserve the stored int8 weights and replace activation quantization with float MatMul."""
    producers = {out: node for node in model.graph.node for out in node.output}
    initializers = {value.name for value in model.graph.initializer}
    dense = {}
    replacements = {}
    # Previously exported bundles already use float activations. Recover their
    # int8 initializer names without rebuilding or requantizing the graph.
    if not any(node.op_type == 'MatMulInteger' for node in model.graph.node):
        for node in model.graph.node:
            if (node.op_type != 'MatMul' or not node.name.startswith('/encoder/layer.')
                    or not node.input[1].endswith('_ort_dequantized')):
                continue
            dequantize = producers[node.input[1]]
            centered = producers[dequantize.input[0]]
            weight = producers[centered.input[0]].input[0]
            zero = producers[centered.input[1]].input[0]
            scale = dequantize.input[1]
            if dequantize.op_type != 'Mul' or centered.op_type != 'Sub' or not {weight, zero, scale} <= initializers:
                raise ValueError(f'Unrecognised weight-only projection: {node.name}')
            key = node.name.removeprefix('/').removesuffix('/MatMul').replace('/', '.')
            dense[key] = LinearWeights(weight, scale, zero)
        if len(dense) != 72:
            raise ValueError(f'Expected 72 pinned BERT projections, found {len(dense)}')
        return model, dense
    for node in model.graph.node:
        if node.op_type != 'MatMulInteger':
            continue
        source = producers[node.input[0]]
        if source.op_type != 'DynamicQuantizeLinear' or node.input[1] not in initializers:
            raise ValueError(f'Unrecognised quantized projection: {node.name}')
        name = node.name.removesuffix('_quant')
        key = name.removeprefix('/').removesuffix('/MatMul').replace('/', '.')
        weight = node.input[1]
        params = LinearWeights(weight, weight.removesuffix('_quantized') + '_scale', node.input[3])
        if params.scale not in initializers or params.zero not in initializers:
            raise ValueError(f'Missing quantization parameters: {name}')
        dequantized = weight + '_ort_dequantized'
        output = name + '_output_0'
        if output not in producers:
            raise ValueError(f'Missing projection output: {name}')
        weight_float = weight + '_float'
        zero_float = weight + '_zero_float'
        centered = weight + '_centered'
        replacements[output] = (
            helper.make_node('Cast', [weight], [weight_float], to=onnx.TensorProto.FLOAT),
            helper.make_node('Cast', [params.zero], [zero_float], to=onnx.TensorProto.FLOAT),
            helper.make_node('Sub', [weight_float, zero_float], [centered]),
            helper.make_node('Mul', [centered, params.scale], [dequantized]),
            helper.make_node('MatMul', [source.input[0], dequantized], [output], name=name),
        )
        dense[key] = params
    if len(dense) != 72:
        raise ValueError(f'Expected 72 pinned BERT projections, found {len(dense)}')
    nodes = [candidate for node in model.graph.node
             for candidate in replacements.get(node.output[0], (node,))]
    del model.graph.node[:]
    model.graph.node.extend(nodes)
    model = onnx.utils.Extractor(model).extract_model(
        [value.name for value in model.graph.input], ['last_hidden_state'])
    onnx.checker.check_model(model)
    return model, dense


class TransformerBlock(nn.Module):
    def __init__(self, config):
        super().__init__()
        size = config['hidden_size']
        self.heads = config['num_attention_heads']
        self.head_size = size // self.heads
        self.query = nn.Linear(size, size)
        self.key = nn.Linear(size, size)
        self.value = nn.Linear(size, size)
        self.attention = nn.Linear(size, size)
        self.norm_attention = nn.LayerNorm(size, eps=config['layer_norm_eps'])
        self.intermediate = nn.Linear(size, config['intermediate_size'])
        self.output = nn.Linear(config['intermediate_size'], size)
        self.norm_output = nn.LayerNorm(size, eps=config['layer_norm_eps'])

    def forward(self, hidden, mask):
        batch, tokens, size = hidden.shape

        def project(layer):
            return layer(hidden).reshape(batch, tokens, self.heads, self.head_size).transpose(1, 2)

        scores = (project(self.query) @ project(self.key).transpose(-1, -2)) / sqrt(self.head_size)
        scores = scores.masked_fill(~mask[:, None, None, :], -10000)
        attention = (scores.softmax(-1) @ project(self.value)).transpose(1, 2).reshape(batch, tokens, size)
        hidden = self.norm_attention(hidden + self.attention(attention))
        return self.norm_output(hidden + self.output(F.gelu(self.intermediate(hidden))))


PROJECTIONS = {
    'query': 'attention.self.query', 'key': 'attention.self.key', 'value': 'attention.self.value',
    'attention': 'attention.output.dense', 'intermediate': 'intermediate.dense', 'output': 'output.dense',
}
NORMALIZATIONS = {'norm_attention': 'attention.output.LayerNorm', 'norm_output': 'output.LayerNorm'}


class TrainableTail(nn.Module):
    def __init__(self, config, layers):
        super().__init__()
        self.first = config['num_hidden_layers'] - layers
        self.blocks = nn.ModuleList(TransformerBlock(config) for _ in range(layers))
        self.pool_logit = nn.Parameter(torch.tensor(log(19.0)))
        self.scam = nn.Linear(config['hidden_size'], 1)
        self.category = nn.Linear(config['hidden_size'], len(CONFIG['categories']))

    def embedding(self, hidden, mask):
        for block in self.blocks:
            hidden = block(hidden, mask)
        weights = mask.unsqueeze(-1)
        mean = (hidden * weights).sum(1) / weights.sum(1)
        mix = self.pool_logit.sigmoid()
        return F.normalize(mix * mean + (1 - mix) * hidden[:, 0], dim=1)

    def forward(self, hidden, mask):
        embedding = self.embedding(hidden, mask)
        return self.scam(embedding).squeeze(-1), self.category(embedding)

    def update_graph_weights(self, model, dense, exporting=False):
        initializers = {value.name: value for value in model.graph.initializer}

        def transfer(parameter, name, transpose=False):
            value = initializers[name]
            if exporting:
                array = parameter.detach().numpy()
                value.CopyFrom(numpy_helper.from_array(array.T if transpose else array, name))
            else:
                array = numpy_helper.to_array(value).copy()
                parameter.copy_(torch.from_numpy(array.T if transpose else array))

        with torch.no_grad():
            for index, block in enumerate(self.blocks, self.first):
                prefix = f'encoder.layer.{index}.'
                for attr, name in PROJECTIONS.items():
                    layer = getattr(block, attr)
                    key = dense[prefix + name]
                    quant = initializers[key.weight]
                    scale = initializers[key.scale]
                    zero = initializers[key.zero]
                    transfer(layer.bias, prefix + name + '.bias')
                    if exporting:
                        weight = layer.weight.detach().numpy().T
                        scales = (np.abs(weight).max(axis=0).clip(1e-8) / 127).astype(np.float32)
                        quantized = np.rint(weight / scales).clip(-127, 127).astype(np.int8)
                        for initializer, array in ((quant, quantized), (scale, scales), (zero, np.zeros_like(scales, dtype=np.int8))):
                            initializer.CopyFrom(numpy_helper.from_array(array, initializer.name))
                    else:
                        weight = (numpy_helper.to_array(quant).astype(np.float32) - numpy_helper.to_array(zero))
                        layer.weight.copy_(torch.from_numpy((weight * numpy_helper.to_array(scale)).T.copy()))
                for attr, name in NORMALIZATIONS.items():
                    layer = getattr(block, attr)
                    transfer(layer.weight, prefix + name + '.weight')
                    transfer(layer.bias, prefix + name + '.bias')


def frozen_prefix(model, first, hidden_size, destination):
    name = (f'/encoder/layer.{first - 1}/output/LayerNorm/Add_1_output_0' if first else
            '/embeddings/LayerNorm/Add_1_output_0')
    model.graph.value_info.append(helper.make_tensor_value_info(name, onnx.TensorProto.FLOAT,
                                                               ['batch', 'tokens', hidden_size]))
    prefix = onnx.utils.Extractor(model).extract_model([value.name for value in model.graph.input], [name])
    onnx.save(prefix, destination)


def length_batches(lengths, batch_size, seed=None):
    order = np.argsort(lengths, kind='stable')
    batches = [order[index:index + batch_size] for index in range(0, len(order), batch_size)]
    if seed is not None:
        np.random.default_rng(seed).shuffle(batches)
    return batches


def cache_hidden(encoder, rows, directory, name, batch_size, deadline, report=False):
    """Store one packed float16 hidden sequence per example. Padding is added per batch."""
    tokens = [encoder.row_tokens(row) for row in rows]
    lengths = np.array([len(ids) for ids, _ in tokens])
    offsets = np.concatenate(([0], np.cumsum(lengths)))
    output = encoder.session.get_outputs()[0]
    location = directory / (name + '.npy')
    cache = np.lib.format.open_memmap(location, mode='w+', dtype=np.float16,
                                      shape=(offsets[-1], output.shape[-1]))
    batches = length_batches(lengths, batch_size)
    for number, batch in enumerate(batches, 1):
        if perf_counter() >= deadline:
            raise TimeoutError('Time budget expired while caching frozen activations')
        hidden, = encoder.session.run([output.name], encoder.inputs_for([tokens[i] for i in batch]))
        for index, state in zip(batch, hidden, strict=True):
            cache[offsets[index]:offsets[index + 1]] = state[:lengths[index]]
        if report and (number % 128 == 0 or number == len(batches)):
            print(f'{name}: {min(number * batch_size, len(rows))}/{len(rows)} frozen states', flush=True)
    cache.flush()
    return cache, lengths, offsets


def read_batch(data, indexes):
    cache, lengths, offsets = data
    width = max(lengths[indexes])
    hidden = np.zeros((len(indexes), width, cache.shape[-1]), dtype=np.float32)
    mask = np.arange(width)[None, :] < lengths[indexes, None]
    for local, index in enumerate(indexes):
        hidden[local, :lengths[index]] = cache[offsets[index]:offsets[index + 1]]
    return torch.from_numpy(hidden), torch.from_numpy(mask)


def fit_tail(tail, cached_train, train, cached_dev, dev, batch_size, deadline, message_heads=None,
             encoder_rate=None):
    optimizer = torch.optim.AdamW([
        {'params': tail.blocks.parameters(), 'lr': encoder_rate or CONFIG['encoderLearningRate']},
        {'params': [tail.pool_logit, *tail.scam.parameters(), *tail.category.parameters()],
         'lr': CONFIG['headLearningRate']},
    ])

    def labels(rows):
        binary = torch.tensor([int(row['label'] == 'scam') for row in rows], dtype=torch.float32)
        categories = torch.tensor([[int(row['label'] == 'scam' and category in row['categories'])
                                    for category in CONFIG['categories']] for row in rows], dtype=torch.float32)
        return binary, categories

    y, categories = labels(train)
    dev_y, dev_categories = labels(dev)
    binary_weight = (1 - y).sum() / y.sum().clamp(min=1)
    positives = categories.sum(0)
    category_weight = ((len(train) - positives) / positives.clamp(min=1)).clamp(max=20)

    def message_targets(rows):
        if message_heads is None:
            return None
        width = len(CONFIG['categories']) + 1
        return torch.tensor([row.get('teacher', [float('nan')] * width) for row in rows], dtype=torch.float32)

    train_teacher, dev_teacher = message_targets(train), message_targets(dev)
    if message_heads is not None:
        heads = [message_heads['scam'], *message_heads['categories']]
        teacher_weight = torch.tensor([head['weights'] for head in heads], dtype=torch.float32)
        teacher_bias = torch.tensor([head['bias'] for head in heads], dtype=torch.float32)

    def loss(cache, indexes, targets, tags, teacher):
        embedding = tail.embedding(*read_batch(cache, indexes))
        binary, multi = tail.scam(embedding).squeeze(-1), tail.category(embedding)
        if teacher is None:
            return F.binary_cross_entropy_with_logits(binary, targets[indexes], pos_weight=binary_weight) + (
                .5 * F.binary_cross_entropy_with_logits(multi, tags[indexes], pos_weight=category_weight))
        expected = teacher[indexes]
        messages = torch.isfinite(expected[:, 0])
        calls = ~messages
        total = embedding.sum() * 0
        if calls.any():
            total = total + F.binary_cross_entropy_with_logits(binary[calls], targets[indexes][calls], pos_weight=binary_weight)
            total = total + .5 * F.binary_cross_entropy_with_logits(multi[calls], tags[indexes][calls], pos_weight=category_weight)
        if messages.any():
            replay = F.linear(embedding[messages], teacher_weight, teacher_bias)
            total = total + .15 * F.mse_loss(replay, expected[messages])
        return total

    best_state = None
    best_loss = float('inf')
    history = []
    for epoch in range(CONFIG['epochs']):
        tail.train()
        batches = length_batches(cached_train[1], batch_size, CONFIG['seed'] + epoch)
        for number, indexes in enumerate(batches, 1):
            if perf_counter() >= deadline:
                if best_state is None:
                    raise TimeoutError('Time budget expired before the first complete epoch')
                tail.load_state_dict(best_state)
                return history
            optimizer.zero_grad(set_to_none=True)
            value = loss(cached_train, indexes, y, categories, train_teacher)
            value.backward()
            nn.utils.clip_grad_norm_(tail.parameters(), 1.0)
            optimizer.step()
            if message_heads is not None and number % 128 == 0:
                print(f'epoch {epoch + 1}: {number}/{len(batches)} batches', flush=True)
        tail.eval()
        with torch.no_grad():
            total = sum(float(loss(cached_dev, indexes, dev_y, dev_categories, dev_teacher)) * len(indexes)
                        for indexes in length_batches(cached_dev[1], batch_size))
        dev_loss = total / len(dev)
        history.append({'epoch': epoch + 1, 'validationLoss': dev_loss})
        print(f'epoch {epoch + 1}: validation loss {dev_loss:.5f}', flush=True)
        if dev_loss >= best_loss:
            break
        best_loss = dev_loss
        best_state = deepcopy(tail.state_dict())
    if best_state is None:
        raise ValueError('Fine-tuning produced no finite validation loss')
    tail.load_state_dict(best_state)
    return history


def seed_cpu(threads):
    torch.manual_seed(CONFIG['seed'])
    torch.set_num_threads(threads)
    torch.use_deterministic_algorithms(True)
    ort.set_seed(CONFIG['seed'])
