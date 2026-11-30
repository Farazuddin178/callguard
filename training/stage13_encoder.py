"""Prepare and run the frozen, quantized sentence encoders on CPU."""

from collections import Counter
from concurrent.futures import ThreadPoolExecutor
import math
from pathlib import Path
import re
from shutil import copyfileobj
import tarfile
from time import perf_counter
from urllib.request import urlopen

import numpy as np
import onnx
from onnx import helper, numpy_helper
import onnxruntime as ort
from tokenizers import Tokenizer

from stage13_bundle import ASSETS, CONFIG, file_hash, read_json, write_json
from stage13_data import form


def download(item):
    path, url, digest = item
    if path.is_file() and file_hash(path) == digest:
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    partial = path.with_suffix(path.suffix + '.part')
    with urlopen(url, timeout=90) as response, partial.open('wb') as stream:
        copyfileobj(response, stream)
    if file_hash(partial) != digest:
        raise ValueError(f'Download checksum differs: {url}')
    partial.replace(path)
    print(f'Downloaded {path.name}: {path.stat().st_size:,} bytes', flush=True)


def fetch_assets(work):
    files = [(work / 'upstream' / key / asset,
              f'https://huggingface.co/{spec["modelId"]}/resolve/{spec["revision"]}/{asset}', spec['sha256'][asset])
             for key, spec in CONFIG['candidates'].items() for asset in ASSETS]
    corpus_files = [(work / 'corpus' / url.rsplit('/', maxsplit=1)[-1], url, digest)
                    for url, digest in CONFIG['pruningCorpora'].items()]
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(download, files + corpus_files))
    return [path for path, _, _ in corpus_files]


def corpus_sentences(paths):
    for path in paths:
        with tarfile.open(path, 'r:gz') as archive:
            member = next(item for item in archive.getmembers()
                          if item.isfile() and item.name.endswith('-sentences.txt'))
            with archive.extractfile(member) as stream:
                for line in stream:
                    _, sentence = line.decode('utf8').rstrip().split('\t', maxsplit=1)
                    yield sentence


def token_counts(tokenizer, texts, prefix):
    counts = Counter()
    batch = []
    for text in texts:
        batch.append(prefix + text)
        if len(batch) >= 256:
            counts.update(token for encoding in tokenizer.encode_batch(batch) for token in encoding.ids)
            batch.clear()
    counts.update(token for encoding in tokenizer.encode_batch(batch) for token in encoding.ids)
    return counts


def vocabulary_selection(tokenizer_json, train_counts, corpus_counts, limit, source_vocab):
    vocabulary = tokenizer_json['model']['vocab']
    special_ids = {item['id'] for item in tokenizer_json['added_tokens']}
    # Retain all single-character pieces seen in the corpus, as well as every
    # piece in training. Spend remaining space on the most common corpus pieces.
    needed = special_ids | set(train_counts) | {
        token for token in corpus_counts if len(vocabulary[token][0]) == 1
    }
    if len(needed) > limit or any(token >= source_vocab for token in needed):
        raise ValueError(f'Embedding budget cannot hold required token IDs ({len(needed):,} > {limit:,})')
    ranked = sorted((token for token in corpus_counts if token not in needed),
                    key=lambda token: (-corpus_counts[token], token))
    return np.array(sorted(needed | set(ranked[:limit - len(needed)])), dtype=np.int64)


def trace_embedding_gather(model, weight_name):
    consumers = [node for node in model.graph.node if weight_name in node.input]
    if len(consumers) == 1 and consumers[0].op_type == 'DequantizeLinear':
        data_name = consumers[0].output[0]
        consumers = [node for node in model.graph.node if data_name in node.input]
    if len(consumers) != 1 or consumers[0].op_type != 'Gather' or consumers[0].input[1] != 'input_ids':
        raise ValueError('The quantized word embedding layout changed upstream')
    return consumers[0]


def prune_encoder(upstream, bundle, prefix, train, corpus_paths):
    bundle.mkdir(parents=True, exist_ok=True)
    (bundle / 'onnx').mkdir(exist_ok=True)
    tokenizer_json = read_json(upstream / 'tokenizer.json')
    for file in ASSETS[:-1]:
        write_json(bundle / file, read_json(upstream / file))
    tokenizer = Tokenizer.from_file(str(bundle / 'tokenizer.json'))
    onnx_path = bundle / ASSETS[-1]
    model = onnx.load(upstream / ASSETS[-1])
    weight, = (weight for weight in model.graph.initializer
               if len(weight.dims) == 2 and 'word_embeddings' in weight.name
               and weight.dims[0] >= 250_000 and weight.data_type in (onnx.TensorProto.INT8, onnx.TensorProto.UINT8))
    original = numpy_helper.to_array(weight)
    gather = trace_embedding_gather(model, weight.name)

    # ORT-exported embedding weights use a single quantization scale. Reject any
    # future upstream graph with per-row scales rather than silently misaligning it.
    names = {value.name: value for value in model.graph.initializer}
    for node in model.graph.node:
        if node.op_type == 'DequantizeLinear' and node.input[0] in (weight.name, gather.output[0]):
            if any(math.prod(names[name].dims) != 1 for name in node.input[1:]):
                raise ValueError('The quantized embedding scale layout changed upstream')

    # Exact original tokenizer IDs still feed the model. Change only the word
    # Gather's row index. Unknown/pruned pieces use the original <unk> row.
    unknown = tokenizer.token_to_id('<unk>')
    if unknown is None:
        raise ValueError('Tokenizer is missing its unknown-token ID')
    remap_bytes = original.shape[0] * np.dtype(np.int32).itemsize
    other_bytes = sum((bundle / name).stat().st_size for name in ASSETS[:-1])
    fixed_bytes = model.ByteSize() - original.nbytes + remap_bytes + other_bytes + 200_000
    limit = min(original.shape[0], (CONFIG['downloadLimitBytes'] - fixed_bytes) // original.shape[1])
    train_counts = token_counts(tokenizer, (row['text'] for row in train), prefix)
    corpus_counts = token_counts(tokenizer, corpus_sentences(corpus_paths), prefix)
    kept = vocabulary_selection(tokenizer_json, train_counts, corpus_counts, limit, original.shape[0])
    unknown_row = np.searchsorted(kept, unknown)
    remap = np.full(original.shape[0], unknown_row, dtype=np.int32)
    remap[kept] = np.arange(len(kept), dtype=np.int32)
    compact = original[kept]
    weight.CopyFrom(numpy_helper.from_array(compact, name=weight.name))
    model.graph.initializer.append(numpy_helper.from_array(remap, name='callguard_token_remap'))
    gather.input[1] = 'callguard_embedding_ids'
    index = next(index for index, node in enumerate(model.graph.node) if node.output == gather.output)
    model.graph.node.insert(index, helper.make_node('Gather', ['callguard_token_remap', 'input_ids'],
                                                    ['callguard_embedding_ids'], name='CallGuardTokenRemap'))
    onnx.checker.check_model(model)
    onnx.save(model, onnx_path)
    return kept, remap, unknown_row


class OnnxEncoder:
    def __init__(self, model: Path, tokenizer: Path, prefix: str, threads=1, mean_weight=1.0):
        options = ort.SessionOptions()
        options.intra_op_num_threads = threads
        options.inter_op_num_threads = 1
        self.session = ort.InferenceSession(str(model), sess_options=options, providers=['CPUExecutionProvider'])
        self.inputs = {tensor.name for tensor in self.session.get_inputs()}
        self.tokenizer = Tokenizer.from_file(str(tokenizer))
        self.prefix = prefix
        self.mean_weight = mean_weight
        self.max_tokens = CONFIG['maxTokens']
        self.pad_token = self.tokenizer.token_to_id('<pad>')
        if self.pad_token is None:
            raise ValueError('Tokenizer is missing its padding token ID')

    def encode_tokens(self, text):
        # The shipped JS tokenizer slices already-tokenized input from the
        # right when it reaches max_length, including the final special token.
        encoding = self.tokenizer.encode(self.prefix + text)
        return encoding.ids[:self.max_tokens], encoding.type_ids[:self.max_tokens]

    def row_tokens(self, row):
        text = row['text']
        encoding = self.tokenizer.encode(self.prefix + text)
        limit = CONFIG['callMaxTokens'] if form(row) == 'call' else self.max_tokens
        while form(row) == 'call' and text and len(encoding.ids) > limit:
            cut = max(1, math.ceil(len(text) * (1 - limit / len(encoding.ids))))
            text = re.sub(r'^\S+\s+', '', text[cut:])
            encoding = self.tokenizer.encode(self.prefix + text)
        return encoding.ids[:limit], encoding.type_ids[:limit]

    def inputs_for(self, tokens):
        width = max(len(ids) for ids, _ in tokens)
        shape = (len(tokens), width)
        input_ids = np.full(shape, self.pad_token, dtype=np.int64)
        attention_mask = np.zeros(shape, dtype=np.int64)
        token_type_ids = np.zeros(shape, dtype=np.int64)
        for index, (ids, types) in enumerate(tokens):
            input_ids[index, :len(ids)] = ids
            attention_mask[index, :len(ids)] = 1
            token_type_ids[index, :len(ids)] = types
        available = {'input_ids': input_ids, 'attention_mask': attention_mask, 'token_type_ids': token_type_ids}
        return {name: available[name] for name in self.inputs}

    def embed(self, tokens):
        inputs = self.inputs_for(tokens)
        states, = self.session.run(['last_hidden_state'], inputs)
        attention_mask = inputs['attention_mask']
        mask = attention_mask[:, :, None].astype(np.float32)
        mean = np.sum(states * mask, axis=1) / np.sum(mask, axis=1)
        pooled = self.mean_weight * mean + (1 - self.mean_weight) * states[:, 0]
        return pooled / np.linalg.norm(pooled, axis=1, keepdims=True)

    def encode_batch(self, texts):
        return self.embed([self.encode_tokens(text) for text in texts])

    def encode(self, rows, batch_size):
        return np.vstack([self.encode_batch([row['text'] for row in rows[i:i + batch_size]])
                          for i in range(0, len(rows), batch_size)])

    def encode_rows(self, rows):
        return np.vstack([self.embed([self.row_tokens(row)]) for row in rows])

    def latency(self, rows):
        self.embed([self.row_tokens(rows[0])])
        elapsed = []
        for row in rows:
            start = perf_counter()
            self.embed([self.row_tokens(row)])
            elapsed.append((perf_counter() - start) * 1000)
        return {'windows': len(elapsed), 'p50Ms': float(np.percentile(elapsed, 50)),
                'p95Ms': float(np.percentile(elapsed, 95))}


def verify_remap(upstream, encoder, rows, kept, remap, unknown_row):
    upstream_tokenizer = Tokenizer.from_file(str(upstream / 'tokenizer.json'))
    covered = []
    retained_tokens = 0
    all_tokens = 0
    for row in rows:
        original = upstream_tokenizer.encode(encoder.prefix + row['text']).ids[:encoder.max_tokens]
        current, _ = encoder.encode_tokens(row['text'])
        if original != current:
            raise ValueError(f'Tokenizer IDs differ from upstream: {row["id"]}')
        ids = np.array(original, dtype=np.int64)
        compact = remap[ids]
        found = kept[compact] == ids
        if np.any(compact[~found] != unknown_row):
            raise ValueError(f'Tokenizer remap differs from the retained token IDs: {row["id"]}')
        retained_tokens += int(found.sum())
        all_tokens += len(found)
        if found.all():
            covered.append(row)
    token_coverage = retained_tokens / all_tokens
    if token_coverage < CONFIG['minimumHeldOutTokenCoverage']:
        raise ValueError(f'Insufficient retained token coverage: {retained_tokens}/{all_tokens}')
    baseline = OnnxEncoder(upstream / ASSETS[-1], upstream / 'tokenizer.json', encoder.prefix)
    original_embeddings = baseline.encode(covered, CONFIG['batchSize'])
    compact_embeddings = encoder.encode(covered, CONFIG['batchSize'])
    np.testing.assert_allclose(original_embeddings, compact_embeddings, rtol=0, atol=1e-6)
    return {'tokenizerIdParityRows': len(rows), 'embeddingParityRows': len(covered),
            'tokenParityRate': token_coverage, 'retainedTokenRows': len(kept),
            'sourceTokenRows': len(remap),
            'maxAbsoluteEmbeddingDifference': float(np.max(np.abs(original_embeddings - compact_embeddings)))}
