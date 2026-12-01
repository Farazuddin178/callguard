"""Fine-tune an approved encoder on audited call contexts with message rehearsal."""

from hashlib import sha256
from math import log
from pathlib import Path
import shutil
from time import perf_counter

import numpy as np
import onnx
import torch

from stage13 import rounded_head
from stage13_bundle import ASSETS, CONFIG, bundle_manifest, dataset, file_hash, read_json, verify_bundle, write_json
from stage13_context import candidate, context_rows, embeddings, open_calls
from stage13_data import near_duplicates, normalize
from stage13_finetune import TrainableTail, cache_hidden, fit_tail, frozen_prefix, seed_cpu, weight_only_graph
from stage16 import (DATA, LEGACY_TRAIN, LEGACY_VALIDATION, TRAIN, VALIDATION, checked_splits, comparable_rows,
                     reference_files, targets, validate_calls)
from stage13_encoder import OnnxEncoder


def training_windows(calls):
    labels, tactics, _ = targets(calls, 3)
    examples = []
    seen = set()
    for row, positive, tags in zip(context_rows(calls, 3), labels, tactics, strict=True):
        clean = normalize(row['text'])
        key = (clean, positive, tuple(sorted(tags)))
        if not clean or key in seen:
            continue
        seen.add(key)
        examples.append({**row, 'label': 'scam' if positive else 'safe', 'categories': sorted(tags)})
    return examples


def ordered(rows):
    return sorted(rows, key=lambda row: sha256(row['id'].encode()).digest())


def rehearsal_rows():
    sample = ordered(dataset(DATA / 'stage13-train-ft-messages.jsonl'))[:1536]
    validation = [row for row in dataset(DATA / 'stage13-validation-ft.jsonl') if '-message-' in row['id']]
    heldout = [*validation]
    for file in reference_files():
        rows = open_calls([file])
        heldout.extend(comparable_rows(rows) if 'windows' in rows[0] else rows)
    excluded = {match['row'] for match in near_duplicates(sample, heldout)}
    return [row for row in sample if row['id'] not in excluded], ordered(validation)[:192], len(excluded)


def annotate_messages(encoder, rows, heads):
    weights = np.array([head['weights'] for head in [heads['scam'], *heads['categories']]]).T
    bias = np.array([head['bias'] for head in [heads['scam'], *heads['categories']]])
    return [{**row, 'teacher': logits.tolist()}
            for row, logits in zip(rows, embeddings(encoder, rows, 1) @ weights + bias, strict=True)]


def fit_call_tail(work, split_dir, base, args):
    started = perf_counter()
    # Reserve time for quantized export and call calibration.
    deadline = started + args.max_minutes * 60 - 600
    seed_cpu(args.threads)
    heads, teacher, identity = candidate(base)
    raw_train = open_calls([*LEGACY_TRAIN, TRAIN])
    raw_val = open_calls([LEGACY_VALIDATION, VALIDATION])
    validate_calls([*raw_train, *raw_val])
    splits, _, _ = checked_splits(split_dir, raw_train, raw_val)
    call_train = training_windows(splits['train'])
    call_val = ordered(training_windows([call for call in splits['validation'] if not call['id'].endswith('-long')]))[:1024]
    messages, validation_messages, excluded = rehearsal_rows()
    train = [*call_train, *annotate_messages(teacher, messages, heads)]
    dev = [*call_val, *annotate_messages(teacher, validation_messages, heads)]
    print(f'{args.top_layers} layers, {len(call_train)} training contexts, {len(messages)} rehearsal messages, '
          f'{excluded} rehearsal overlap exclusions, {len(dev)} early-stopping rows', flush=True)
    del teacher
    cache = work / 'cache'
    cache.mkdir(parents=True, exist_ok=True)
    graph, dense = weight_only_graph(onnx.load(base / ASSETS[-1]))
    config = read_json(base / 'config.json')
    tail = TrainableTail(config, args.top_layers)
    tail.update_graph_weights(graph, dense)
    context = heads['context']
    tactic = {item['id']: item for item in context.get('categories', [])}
    categories = [tactic.get(item['id'], item) for item in heads['categories']]
    with torch.no_grad():
        mix = heads['meanWeight']
        tail.pool_logit.fill_(log(mix / (1 - mix)))
        tail.pool_logit.requires_grad_(False)
        for layer, rows in ((tail.scam, [context['scam']]), (tail.category, categories)):
            layer.weight.copy_(torch.tensor([row['weights'] for row in rows]))
            layer.bias.copy_(torch.tensor([row['bias'] for row in rows]))
    prefix_path = cache / 'frozen.onnx'
    frozen_prefix(graph, tail.first, config['hidden_size'], prefix_path)
    encoder = OnnxEncoder(prefix_path, base / 'tokenizer.json', heads['input']['prefix'], threads=args.threads)
    bank = cache_hidden(encoder, train, cache, 'train', args.batch_size, deadline, report=True)
    early = cache_hidden(encoder, dev, cache, 'early', args.batch_size, deadline, report=True)
    history = fit_tail(tail, bank, train, early, dev, args.batch_size, deadline,
                       message_heads=heads, encoder_rate=1e-5)
    tail.update_graph_weights(graph, dense, exporting=True)
    onnx.checker.check_model(graph)
    output = work / 'base'
    (output / 'onnx').mkdir(parents=True, exist_ok=False)
    for asset in (*ASSETS[:-1],):
        shutil.copyfile(base / asset, output / asset)
    onnx.save(graph, output / ASSETS[-1])
    new_context = {'segments': 3,
                   'scam': rounded_head(tail.scam.weight.detach().numpy()[0], float(tail.scam.bias.detach()[0])),
                   'categories': [{'id': name, **rounded_head(weight, float(bias))}
                                  for name, weight, bias in zip(CONFIG['categories'], tail.category.weight.detach().numpy(),
                                                               tail.category.bias.detach(), strict=True)]}
    bundle_hash = sha256((identity['headsSha256'] + file_hash(output / ASSETS[-1])
                          + file_hash(TRAIN) + file_hash(VALIDATION)).encode()).hexdigest()
    write_json(output / 'heads.json', {**heads, 'context': new_context, 'configHash': bundle_hash})
    manifest = bundle_manifest(output, read_json(base / 'manifest.json')['modelId'], bundle_hash)
    write_json(output / 'manifest.json', manifest)
    verify_bundle(output)
    write_json(work / 'training.json', {'layers': args.top_layers, 'threads': args.threads,
                                        'trainingContexts': len(call_train), 'rehearsalMessages': len(messages),
                                        'rehearsalRemoved': excluded, 'earlyStoppingRows': len(dev),
                                        'epochs': history, 'seconds': perf_counter() - started,
                                        'maxMinutes': args.max_minutes, 'modelSha256': file_hash(output / ASSETS[-1])})
    print(f'{args.top_layers} layers exported after {perf_counter() - started:.1f}s', flush=True)
