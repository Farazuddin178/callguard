"""Fit contextual E5 heads and a prefix aggregator without using holdouts."""

import argparse
from collections import Counter
import json
from pathlib import Path

import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler
from threadpoolctl import threadpool_limits

from stage13 import predictions
from stage13_bundle import ASSETS, bundle_manifest, file_hash, read_json, write_json
from stage13_encoder import OnnxEncoder


TRAIN_NAMES = {'stage13-calls-train-a.jsonl', 'stage13-calls-train-b.jsonl'}
MAX_CONTEXT_MS = 60_000


def open_calls(paths):
    return [json.loads(line) for path in paths for line in path.read_text(encoding='utf8').splitlines()]


def candidate(bundle):
    manifest = read_json(bundle / 'manifest.json')
    current = bundle_manifest(bundle, manifest['modelId'], manifest['configHash'])
    if current != manifest:
        raise ValueError('Base candidate files differ from their original manifest')
    heads = read_json(bundle / 'heads.json')
    if heads['configHash'] != manifest['configHash'] or heads['input']['callMaxTokens'] != 64:
        raise ValueError('Base encoder metadata differs from manifest or context requirements')
    graph = bundle / ASSETS[-1]
    encoder = OnnxEncoder(graph, bundle / 'tokenizer.json', heads['input']['prefix'], threads=2,
                          mean_weight=heads['meanWeight'])
    return heads, encoder, {'headsSha256': file_hash(bundle / 'heads.json'), 'modelSha256': file_hash(graph)}


def context_rows(calls, count):
    rows = []
    for call in calls:
        windows = call['windows']
        for index, current in enumerate(windows):
            context = [window['text'].strip() for window in windows[max(0, index + 1 - count):index + 1]
                       if current['ms'] - window['ms'] <= MAX_CONTEXT_MS]
            rows.append({'id': f'{call["id"]}:{index}', 'text': '\n'.join(context)})
    return rows


def embeddings(encoder, rows, batch):
    # Each unique context is encoded once. Singleton inference for calibration and
    # holdouts matches the live quantized WebView model.
    unique = list({row['text']: row for row in rows}.values())
    arrays = []
    for index in range(0, len(unique), batch):
        arrays.append(encoder.embed([encoder.row_tokens(row) for row in unique[index:index + batch]]))
    bank = np.vstack(arrays)
    indexes = {row['text']: index for index, row in enumerate(unique)}
    return bank[[indexes[row['text']] for row in rows]]


def endpoint_labels(calls):
    return [int(call['label'] == 'scam' and (window.get('label') == 'scam'
                    or 'label' not in window and index >= len(call['windows']) // 3))
            for call in calls for index, window in enumerate(call['windows'])]


def prediction_set(path, calls, count, scores):
    cursor = 0
    rows = []
    for call in calls:
        end = cursor + len(call['windows'])
        rows.append({'id': call['id'], 'windows': scores[cursor:end]})
        cursor = end
    return {'file': path.name, 'sha256': file_hash(path), 'segments': count, 'calls': rows}


def fits(bundle, paths, output, forecasts=None):
    if {path.name for path in paths} != TRAIN_NAMES or len(paths) != 2:
        raise ValueError('Encoder-head fitting requires the two training call shards')
    shards = [open_calls([path]) for path in paths]
    calls = [call for shard in shards for call in shard]
    labels = Counter(call['label'] for call in calls)
    if min(labels['scam'], labels['safe']) < 200 or len({call['id'] for call in calls}) != len(calls):
        raise ValueError('Need 200 unique training calls per label')
    heads, encoder, identity = candidate(bundle)
    result = {'version': 1, **identity, 'training': {path.name: file_hash(path) for path in paths}, 'heads': {}}
    truth = endpoint_labels(calls)
    sample = [1 / len(call['windows']) for call in calls for _ in call['windows']]
    sets = []
    print(f'{len(calls)} calls, {len(truth)} windows, {sum(truth)} actionable windows', flush=True)
    for count in (1, 2, 3):
        print(f'Encoding training windows with up to {count} segments', flush=True)
        vectors = embeddings(encoder, context_rows(calls, count), 8)
        with threadpool_limits(limits=1):
            classifier = LogisticRegression(C=20, class_weight='balanced', max_iter=600, random_state=42)
            classifier.fit(vectors, truth, sample_weight=sample)
        head = {'weights': classifier.coef_[0].tolist(), 'bias': float(classifier.intercept_[0])}
        result['heads'][str(count)] = head
        if forecasts:
            scores = predictions(vectors, {**heads, 'scam': head})
            cursor = 0
            for path, shard in zip(paths, shards, strict=True):
                end = cursor + sum(len(call['windows']) for call in shard)
                sets.append(prediction_set(path, shard, count, scores[cursor:end]))
                cursor = end
    write_json(output, result)
    if forecasts:
        write_json(forecasts, {**identity, 'contextSha256': file_hash(output), 'sets': sets})


def export(bundle, fitted_path, paths, output, counts, policy_path=None):
    heads, encoder, identity = candidate(bundle)
    fitted = read_json(fitted_path)
    if any(fitted[key] != value for key, value in identity.items()):
        raise ValueError('Context heads belong to a different encoder')
    is_training = {path.name for path in paths} == TRAIN_NAMES
    if is_training and any(file_hash(path) != fitted['training'][path.name] for path in paths):
        raise ValueError('Training files changed after encoder-head fitting')
    sets = []
    for path in paths:
        calls = open_calls([path])
        for count in counts:
            print(f'{path.name}: {len(calls)} calls, {count} segment(s)', flush=True)
            quantized = embeddings(encoder, context_rows(calls, count), 8 if is_training else 1)
            scores = predictions(quantized, {**heads, 'scam': fitted['heads'][str(count)]})
            sets.append(prediction_set(path, calls, count, scores))
    if policy_path:
        identity['policySha256'] = file_hash(policy_path)
    write_json(output, {**identity, 'contextSha256': file_hash(fitted_path), 'sets': sets})


def fit_aggregators(prefix_file, output):
    source = read_json(prefix_file)
    if set(source['sets']) != TRAIN_NAMES or not source['modes']:
        raise ValueError('Aggregator fitting requires only the training-call prefix export')
    result = {key: source[key] for key in ('headsSha256', 'modelSha256', 'contextSha256', 'sourceSha256', 'sets', 'features')}
    result.update({'prefixSha256': file_hash(prefix_file), 'models': {}})
    with threadpool_limits(limits=1):
        for count, calls in source['modes'].items():
            features = []
            targets = []
            sample = []
            for call in calls:
                actionable_at = -float('inf')
                for prefix in call['prefixes']:
                    if prefix['actionable']:
                        actionable_at = prefix['ms']
                    features.append(prefix['values'])
                    targets.append(int(prefix['ms'] - actionable_at <= MAX_CONTEXT_MS))
                    sample.append(1 / len(call['prefixes']))
            normalized = StandardScaler().fit(features, sample_weight=sample)
            classifier = LogisticRegression(C=1, class_weight='balanced', max_iter=600, random_state=42)
            classifier.fit(normalized.transform(features), targets, sample_weight=sample)
            weights = classifier.coef_[0] / normalized.scale_
            bias = classifier.intercept_[0] - np.dot(weights, normalized.mean_)
            result['models'][count] = {'weights': weights.tolist(), 'bias': float(bias)}
    write_json(output, result)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    sub = cli.add_subparsers(dest='command', required=True)
    fit = sub.add_parser('fit-heads')
    fit.add_argument('bundle', type=Path)
    fit.add_argument('output', type=Path)
    fit.add_argument('train', type=Path, nargs=2)
    fit.add_argument('--training-predictions', type=Path)
    infer = sub.add_parser('predict')
    infer.add_argument('bundle', type=Path)
    infer.add_argument('heads', type=Path)
    infer.add_argument('output', type=Path)
    infer.add_argument('calls', type=Path, nargs='+')
    infer.add_argument('--segments', type=int, choices=(1, 2, 3), nargs='+', default=(1, 2, 3))
    infer.add_argument('--sealed-policy', type=Path)
    fit_prefix = sub.add_parser('fit-aggregators')
    fit_prefix.add_argument('prefixes', type=Path)
    fit_prefix.add_argument('output', type=Path)
    args = cli.parse_args()
    if args.output.exists():
        cli.error('Output already exists')
    args.output.parent.mkdir(parents=True, exist_ok=True)
    if args.command == 'fit-heads':
        if args.training_predictions and args.training_predictions.exists():
            cli.error('Training predictions already exist')
        fits(args.bundle, args.train, args.output, args.training_predictions)
    elif args.command == 'predict':
        clean = [path for path in args.calls if path.name == 'stage13-calls-holdout-c.jsonl']
        if clean:
            if len(args.calls) != 1 or not args.sealed_policy:
                cli.error('The sealed set requires exactly one frozen policy')
            policy = read_json(args.sealed_policy)
            if policy.get('variant') != 'context-call' or policy['holdoutSha256'] != file_hash(clean[0]) or len(args.segments) != 1 \
                    or args.segments[0] != policy['context']['segments'] or policy['contextSha256'] != file_hash(args.heads):
                cli.error('Sealed set, context heads, or segment count differs from frozen policy')
            if policy['headsSha256'] != file_hash(args.bundle / 'heads.json') or \
                    policy['modelSha256'] != file_hash(args.bundle / ASSETS[-1]):
                cli.error('Sealed prediction bundle differs from the frozen policy')
            receipt = args.sealed_policy.parent / (policy['holdoutSha256'] + '.sealed-inference.lock')
            with receipt.open('x', encoding='utf8') as stream:
                stream.write(file_hash(args.sealed_policy) + '\n')
        elif args.sealed_policy:
            cli.error('The sealed policy option is for the sealed set')
        export(args.bundle, args.heads, args.calls, args.output, args.segments, args.sealed_policy)
    else:
        fit_aggregators(args.prefixes, args.output)


if __name__ == '__main__':
    main()
