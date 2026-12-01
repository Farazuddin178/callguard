#!/usr/bin/env python3
"""Fine-tune, compare and verify CallGuard's Stage 13 encoder bundles."""

import argparse
from math import isfinite
from pathlib import Path
import shutil
from time import perf_counter

from stage13_bundle import (ASSETS, CONFIG, PUBLIC, ROOT, bundle_manifest, config_hash, data_splits,
                            file_hash, read_json, sha256_chunks, verify_bundle, write_json)
from stage13_data import augment, distributions, prepared_data, validation_partitions


def classification_metrics(probabilities, labels, threshold):
    scam = sum(labels)
    safe = len(labels) - scam
    true_red = sum(label for probability, label in zip(probabilities, labels, strict=True)
                   if probability >= threshold)
    red = sum(1 for probability in probabilities if probability >= threshold)
    false_red = red - true_red
    return {'scam': scam, 'genuine': safe, 'scamRed': true_red, 'genuineRed': false_red,
            'recall': true_red / scam if scam else None, 'falsePositiveRate': false_red / safe if safe else None,
            'precision': true_red / red if red else None,
            'accuracy': (true_red + safe - false_red) / len(labels)}


def select_threshold(probabilities, labels, false_positive_limit, precision_target=None, ceiling=1.0):
    scores = sorted(set(float(value) for value in probabilities) | {0.0, 1.0})
    thresholds = [left + (right - left) / 2 for left, right in zip(scores, scores[1:])]
    choices = []
    for threshold in thresholds:
        if not 0 < threshold < ceiling:
            continue
        stats = classification_metrics(probabilities, labels, threshold)
        if stats['falsePositiveRate'] <= false_positive_limit and (
                precision_target is None or stats['precision'] is not None and stats['precision'] >= precision_target):
            choices.append((stats['scamRed'], -stats['genuineRed'], threshold))
    return max(choices)[2] if choices else ceiling


def rounded_head(weights, bias):
    return {'weights': [float(f'{value:.9g}') for value in weights], 'bias': float(f'{bias:.9g}')}


def calibrate_heads(heads, sigmoid_embeddings, sigmoid_rows, threshold_embeddings, threshold_rows):
    import numpy as np
    from scipy.special import expit
    from sklearn.linear_model import LogisticRegression
    from threadpoolctl import threadpool_limits

    original = heads['scam']
    weights = np.array(original['weights'])
    logits = sigmoid_embeddings @ weights + original['bias']
    calibration_labels = [int(row['label'] == 'scam') for row in sigmoid_rows]
    with threadpool_limits(limits=1):
        platt = LogisticRegression(solver='liblinear', random_state=CONFIG['seed'], max_iter=1000).fit(
            logits.reshape(-1, 1), calibration_labels)
    slope = float(platt.coef_[0, 0])
    if slope <= 0:
        raise ValueError('Validation shows no positive relationship between scam logits and labels')
    scam_head = rounded_head(weights * slope, original['bias'] * slope + platt.intercept_[0])
    probabilities = expit(threshold_embeddings @ np.array(scam_head['weights']) + scam_head['bias'])
    labels = [int(row['label'] == 'scam') for row in threshold_rows]
    red = select_threshold(probabilities, labels, CONFIG['validationRedFalsePositiveLimit'],
                           CONFIG['validationRedPrecisionTarget'])
    careful = select_threshold(probabilities, labels, CONFIG['validationCarefulFalsePositiveLimit'], ceiling=red)
    if careful == red:
        careful = red - min(red / 2, 1e-7)
    heads['scam'] = scam_head
    heads['thresholds'] = {'careful': careful, 'red': red}
    calibration = {'plattRows': len(sigmoid_rows), 'thresholdRows': len(threshold_rows),
                   'thresholds': heads['thresholds'], 'red': classification_metrics(probabilities, labels, red),
                   'careful': classification_metrics(probabilities, labels, careful)}
    return heads, calibration


def predictions(embeddings, heads):
    import numpy as np
    from scipy.special import expit

    def predict(head):
        return expit(embeddings @ np.array(head['weights']) + head['bias'])

    scam = predict(heads['scam'])
    by_category = [(head['id'], predict(head)) for head in heads['categories']]
    return [{'probability': float(probability),
             'categories': [{'id': category, 'probability': float(values[index])} for category, values in by_category]}
            for index, probability in enumerate(scam)]


def candidate_fit(work, key, spec, train, augmented, partitions, held_out, corpora, training_hash, args):
    import onnx
    from stage13_encoder import OnnxEncoder, prune_encoder, verify_remap
    from stage13_finetune import TrainableTail, cache_hidden, fit_tail, frozen_prefix, seed_cpu, weight_only_graph

    started = perf_counter()
    seed_cpu(args.threads)
    upstream = work / 'upstream' / key
    bundle = work / ('smoke' if args.smoke else 'candidates') / key
    print(f'Preparing {spec["modelId"]}', flush=True)
    remap = prune_encoder(upstream, bundle, spec['prefix'], [*train, *augmented], corpora)
    model_path = bundle / ASSETS[-1]
    tokenizer = bundle / 'tokenizer.json'
    rows = [row for dataset in held_out.values() for row in dataset]
    remap_report = verify_remap(upstream, OnnxEncoder(model_path, tokenizer, spec['prefix']), rows, *remap)
    graph, dense = weight_only_graph(onnx.load(model_path))
    config = read_json(bundle / 'config.json')
    tail = TrainableTail(config, args.top_layers)
    tail.update_graph_weights(graph, dense)
    cache = bundle / 'cache'
    cache.mkdir(exist_ok=True)
    prefix_path = cache / 'frozen.onnx'
    frozen_prefix(graph, tail.first, config['hidden_size'], prefix_path)
    prefix = OnnxEncoder(prefix_path, tokenizer, spec['prefix'], threads=args.threads)
    early, sigmoid, thresholds = partitions
    training_rows = [*train, *augmented]
    if args.smoke:
        training_rows = training_rows[:24] + training_rows[-24:]
        early = early[:24]
    deadline = started + args.max_minutes * 60 - 90
    print(f'{key}: caching {len(training_rows):,} train and {len(early):,} early-stopping states', flush=True)
    bank = cache_hidden(prefix, training_rows, cache, 'train', args.batch_size, deadline)
    dev = cache_hidden(prefix, early, cache, 'early', args.batch_size, deadline)
    history = fit_tail(tail, bank, training_rows, dev, early, args.batch_size, deadline)
    mix = float(tail.pool_logit.detach().sigmoid())
    heads = {'schemaVersion': CONFIG['schemaVersion'], 'configHash': training_hash,
             'input': {'prefix': spec['prefix'], 'maxTokens': CONFIG['maxTokens'],
                       'callMaxTokens': CONFIG['callMaxTokens']},
             'meanWeight': mix,
             'scam': rounded_head(tail.scam.weight.detach().numpy()[0], float(tail.scam.bias.detach()[0])),
             'categories': [{'id': category, **rounded_head(weight, float(bias))}
                            for category, weight, bias in zip(CONFIG['categories'],
                                tail.category.weight.detach().numpy(), tail.category.bias.detach(), strict=True)]}
    tail.update_graph_weights(graph, dense, exporting=True)
    onnx.checker.check_model(graph)
    onnx.save(graph, model_path)
    encoder = OnnxEncoder(model_path, tokenizer, spec['prefix'], mean_weight=mix)
    print(f'{key}: calibrating on verified int8 ONNX bytes', flush=True)
    if args.smoke:
        # A smoke run proves the graph, cache, optimizer and scorer without producing selectable weights.
        fixture = encoder.encode_rows(early)
        write_json(bundle / 'smoke.json', {'rows': len(training_rows), 'epochs': history,
                                          'embeddingWidth': int(fixture.shape[1]), 'graphSha256': file_hash(model_path),
                                          'seconds': perf_counter() - started})
        return
    heads, calibration = calibrate_heads(heads, encoder.encode_rows(sigmoid), sigmoid,
                                         encoder.encode_rows(thresholds), thresholds)
    write_json(bundle / 'heads.json', heads)
    manifest = bundle_manifest(bundle, spec['modelId'], training_hash)
    write_json(bundle / 'manifest.json', manifest)
    verify_bundle(bundle)
    write_json(bundle / 'calibration.json', calibration)
    results = {}
    for dataset, examples in held_out.items():
        scores = predictions(encoder.encode_rows(examples), heads)
        results[dataset] = [{'id': row['id'], **score} for row, score in zip(examples, scores, strict=True)]
    write_json(bundle / 'predictions.json', {'schemaVersion': CONFIG['schemaVersion'], 'configHash': training_hash,
                                             'headsSha256': file_hash(bundle / 'heads.json'),
                                             'modelSha256': file_hash(model_path),
                                             'datasetSha256': {name: sha256_chunks([
                                                 (ROOT / 'data' / f'{name}.jsonl').read_bytes().replace(b'\r\n', b'\n'),
                                             ]) for name in held_out},
                                             'datasets': results})
    fixture_rows = [*held_out['test'][::13], *held_out['stage13-asr'][::max(1, len(held_out['stage13-asr']) // 15)]]
    from stage13_data import form
    fixtures = [{'text': row['text'], 'recent': form(row) == 'call', **score} for row, score in zip(
        fixture_rows, predictions(encoder.encode_rows(fixture_rows), heads), strict=True)]
    write_json(bundle / 'parity.json', {'schemaVersion': CONFIG['schemaVersion'], 'configHash': training_hash,
                                       'headsSha256': file_hash(bundle / 'heads.json'),
                                       'modelSha256': file_hash(model_path),
                                       'cases': fixtures})
    latency = encoder.latency(fixture_rows)
    profile = {'topLayers': args.top_layers, 'threads': args.threads, 'batchSize': args.batch_size,
               'augmentedRows': len(augmented), 'trainingRows': len(train), 'earlyStoppingRows': len(early),
               'epochs': history, 'seconds': perf_counter() - started, 'maxMinutes': args.max_minutes}
    write_json(bundle / 'training.json', profile)
    return {'id': key, 'modelId': spec['modelId'], 'revision': spec['revision'], 'bytes': manifest['totalBytes'],
            'profile': profile, 'validationRows': sum(map(len, partitions)),
            'calibration': calibration, 'desktopLatency': latency, 'remap': remap_report,
            'corpusSha256': {path.name: file_hash(path) for path in corpora}}


def checked_data(work):
    train, validation, held_out = data_splits()
    augmented = [changed for row in train if (changed := augment(row)) is not None]
    filtered, validation, leakage = prepared_data([*train, *augmented], validation, held_out)
    train = [row for row in filtered if not row['id'].endswith('-asr-aug')]
    ids = {row['id'] for row in train}
    augmented = [row for row in filtered if row['id'].endswith('-asr-aug') and row['id'].removesuffix('-asr-aug') in ids]
    work.mkdir(parents=True, exist_ok=True)
    write_json(work / 'leakage.json', leakage)
    print(f'Data: {len(train):,} training, {len(augmented):,} augmented, {len(validation):,} validation; '
          f'{leakage["trainingRemoved"]} training/augmented views and {leakage["validationRemoved"]} validation rows screened', flush=True)
    write_json(work / 'data-counts.json', {'training': len(train), 'augmentations': len(augmented),
                                          'validation': len(validation), 'categories': distributions(train)})
    if len(train) < 10000 or len(validation) < 600:
        raise ValueError('Stage 13 needs at least 10,000 training and 600 validation rows after leakage screening')
    return train, augmented, validation_partitions(validation), held_out


def fit_candidates(work, args):
    from stage13_encoder import fetch_assets

    digest = config_hash()
    train, augmented, partitions, held_out = checked_data(work)
    if config_hash() != digest:
        raise ValueError('Training inputs changed while loading the data')
    corpora = fetch_assets(work)
    report = work / 'comparison.json'
    old = read_json(report) if report.is_file() else {}
    previous = old.get('candidates', {}) if old.get('configHash') == digest else {}
    options = CONFIG['candidates']
    for key in ([args.candidate] if args.candidate else options):
        result = candidate_fit(work, key, options[key], train, augmented, partitions, held_out, corpora, digest, args)
        if args.smoke:
            continue
        previous[key] = result
        write_json(report, {'schemaVersion': CONFIG['schemaVersion'], 'configHash': digest, 'candidates': previous})
        print(f'{key}: {previous[key]["bytes"]:,} bytes, validation red {previous[key]["calibration"]["red"]}',
              flush=True)
    if not args.smoke:
        print(f'Candidate comparison: {report}')


def compare_candidates(work, phone_metrics):
    comparison = read_json(work / 'comparison.json')
    if comparison['configHash'] != config_hash():
        raise ValueError('Candidate comparison is stale. Fit both candidates again.')
    candidates = comparison['candidates']
    measurements = read_json(phone_metrics)
    ranked = []
    for key in CONFIG['candidates']:
        bundle = work / 'candidates' / key
        if key not in candidates or key not in measurements or not release_gates(bundle):
            continue
        candidate = candidates[key]
        phone = measurements[key]
        p95 = phone['p95Ms']
        if not isfinite(p95) or p95 <= 0 or phone['windows'] < 10:
            raise ValueError(f'{key} requires a valid phone p95 from at least 10 windows')
        red = candidate['calibration']['red']
        if not red['scamRed'] or p95 > 500:
            continue
        ranked.append((candidate['bytes'], p95, key))
    if not ranked:
        raise ValueError('No candidate passed held-out, WASM parity and phone timing gates')
    return min(ranked)[-1]


def release_gates(bundle):
    paths = [bundle / 'gate.json', bundle / 'parity-result.json', bundle / 'predictions.json']
    if not all(path.is_file() for path in paths):
        return False
    gate, parity, predictions_file = map(read_json, paths)
    heads_hash = file_hash(bundle / 'heads.json')
    graph_hash = file_hash(bundle / ASSETS[-1])
    return (gate['passed'] and parity['maxWasmDelta'] <= .01 and parity['offlinePassed']
            and all(report['headsSha256'] == heads_hash and report['modelSha256'] == graph_hash
                    for report in (gate, parity, predictions_file))
            and gate['predictionsSha256'] == file_hash(bundle / 'predictions.json')
            and all(sha256_chunks([(ROOT / 'data' / f'{name}.jsonl').read_bytes().replace(b'\r\n', b'\n')]) == digest
                    for name, digest in predictions_file['datasetSha256'].items()))


def select_candidate(work, key, phone_metrics, destination):
    bundle = work / 'candidates' / key
    manifest = verify_bundle(bundle)
    destination.mkdir(parents=True, exist_ok=True)
    for item in manifest['files']:
        path = item['path']
        target = destination / path
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(bundle / path, target)
    shutil.copyfile(bundle / 'manifest.json', destination / 'manifest.json')
    shutil.copyfile(bundle / 'parity.json', work / 'parity.json')
    shutil.copyfile(bundle / 'predictions.json', work / 'predictions.json')
    shutil.copyfile(bundle / 'calibration.json', work / 'calibration.json')
    selection = {'candidate': key, 'configHash': manifest['configHash'], 'bytes': manifest['totalBytes']}
    if phone_metrics:
        selection['phoneMetrics'] = read_json(phone_metrics)
    write_json(work / 'selection.json', selection)
    verify_bundle(destination)
    print(f'Exported {key}: {manifest["totalBytes"]:,} bytes at {destination}')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--work-dir', type=Path, default=ROOT / '.stage13-work')
    commands = parser.add_subparsers(dest='command', required=True)
    fit = commands.add_parser('fit', help='Download, prune, fit and compare the candidate models')
    fit.add_argument('--candidate', choices=CONFIG['candidates'])
    fit.add_argument('--top-layers', type=int, choices=(2, 4, 6), default=4)
    fit.add_argument('--threads', type=int, choices=(1, 2, 4), default=2)
    fit.add_argument('--batch-size', type=int, choices=(4, 8, 16, 32), default=16)
    fit.add_argument('--max-minutes', type=int, choices=range(3, 61), default=60, metavar='3-60')
    fit.add_argument('--smoke', action='store_true', help='Run export and backpropagation on 48 rows without a release bundle')
    fit.add_argument('--call-base', type=Path, help='Fine-tune an approved bundle on Stage 13 and 16 call contexts')
    fit.add_argument('--call-splits', type=Path, default=ROOT / '.stage13-work/stage16-fit')
    select = commands.add_parser('select', help='Export a candidate for a phone run or pick using phone latency')
    mode = select.add_mutually_exclusive_group(required=True)
    mode.add_argument('--candidate', choices=CONFIG['candidates'])
    mode.add_argument('--phone-metrics', type=Path)
    select.add_argument('--output', type=Path, default=PUBLIC)
    check = commands.add_parser('check', help='Check dataset boundaries and the optional shipping bundle')
    check.add_argument('--bundle', type=Path)
    check.add_argument('--audit', action='store_true', help='Screen near duplicates and write data counts')
    call_heads = commands.add_parser('fit-call-heads', help='Refit live heads with the encoder fixed')
    call_heads.add_argument('--base', type=Path, default=PUBLIC)
    call_heads.add_argument('--segments', type=int, choices=(2, 3), nargs='+', default=(2, 3))
    call_heads.add_argument('--max-minutes', type=int, choices=range(3, 61), default=25, metavar='3-60')
    call_heads.add_argument('--binary-profile', choices=('fitted', 'prior'), default='fitted')
    call_policy = commands.add_parser('fit-call-policy', help='Fit on training prefixes and choose cuts on validation calls')
    call_policy.add_argument('--base', type=Path, default=PUBLIC)
    call_policy.add_argument('--output', type=Path, required=True)
    call_policy.add_argument('--genuine-limit', type=float, default=.07)
    args = parser.parse_args()
    if args.command == 'fit':
        if args.call_base:
            from stage16_tail import fit_call_tail

            if args.max_minutes < 15:
                parser.error('Call fine-tuning needs at least 15 minutes including calibration')
            fit_call_tail(args.work_dir, args.call_splits, args.call_base, args)
        else:
            fit_candidates(args.work_dir, args)
    elif args.command == 'select':
        if args.candidate and (args.output.resolve() == PUBLIC.resolve()
                               or PUBLIC.resolve() in args.output.resolve().parents):
            parser.error('Benchmark exports need --output outside public/scam-model. Only a gated selection may stage the default.')
        key = args.candidate or compare_candidates(args.work_dir, args.phone_metrics)
        select_candidate(args.work_dir, key, args.phone_metrics, args.output)
    elif args.command == 'fit-call-heads':
        from stage16 import fit_heads

        fit_heads(args.work_dir, args.base, args.segments, args.max_minutes, args.binary_profile)
    elif args.command == 'fit-call-policy':
        from stage16 import stage_policy

        if not 0 < args.genuine_limit < 1:
            parser.error('--genuine-limit must be between 0 and 1')
        stage_policy(args.work_dir, args.base, args.output, args.genuine_limit)
    else:
        if args.audit:
            checked_data(args.work_dir)
        train, validation, held_out = data_splits()
        print(f'Stage 13 data OK: {len(train):,} training, {len(validation):,} validation, '
              f'{sum(map(len, held_out.values())):,} held-out rows. Config SHA-256 {config_hash()}')
        if args.bundle:
            manifest = verify_bundle(args.bundle)
            print(f'Stage 13 model bundle OK: {manifest["modelId"]}, {manifest["totalBytes"]:,} bytes')


if __name__ == '__main__':
    main()
