"""Prepare paired validation forecasts or freeze a shared-encoder genuine veto."""

import argparse
from hashlib import sha256
import json
from pathlib import Path
import shutil
from time import perf_counter

from threadpoolctl import threadpool_limits

from stage13 import predictions
from stage13_bundle import ASSETS, CONFIG, ROOT, bundle_manifest, file_hash, read_json, verify_bundle, write_json
from stage13_context import candidate
from stage16 import (LEGACY_TRAIN, LEGACY_VALIDATION, TRAIN, VALIDATION, by_call, checked_splits,
                     embed_cached, open_calls, residual_head, targets)


def validate_pair(main, veto):
    verify_bundle(main)
    verify_bundle(veto)
    old, new = (read_json(path / 'heads.json') for path in (main, veto))
    if (file_hash(main / ASSETS[-1]) != file_hash(veto / ASSETS[-1])
            or old['meanWeight'] != new['meanWeight'] or old['input'] != new['input']
            or file_hash(main / 'tokenizer.json') != file_hash(veto / 'tokenizer.json')):
        raise ValueError('The veto must share the approved encoder, tokenizer and pooling')
    if old['policy']['aggregator']['version'] != 1 or 'genuineVeto' in old['policy']:
        raise ValueError('The primary model must use the approved main policy')
    return old, new


def forecast(main, veto, work, output):
    old, new = validate_pair(main, veto)
    _, encoder, identity = candidate(main)
    splits, _, _ = checked_splits(work, open_calls([*LEGACY_TRAIN, TRAIN]), open_calls([LEGACY_VALIDATION, VALIDATION]))
    validation = splits['validation']
    deadline = perf_counter() + 600
    count = old['context']['segments']
    primary = embed_cached(work, encoder, validation, count, 1, 'validation', identity, deadline)
    first = predictions(primary, {**old, 'scam': old['context']['scam']})
    # Compare the selected Stage 16 head with a same-context refit so a tied
    # operating point can reuse the primary encoder result.
    train = embed_cached(work, encoder, splits['train'], count, 8, 'train', identity, deadline)
    labels, _, weights = targets(splits['train'], count)
    with threadpool_limits(limits=1):
        same_context = residual_head(train, labels, weights, old['context']['scam'])
    candidates = []
    for head in ({'segments': count, 'scam': same_context},
                 {name: new['context'][name] for name in ('segments', 'scam')}):
        alternate = (primary if head['segments'] == count else
                     embed_cached(work, encoder, validation, head['segments'], 1, 'validation', identity, deadline))
        second = predictions(alternate, {'scam': head['scam'], 'categories': []})
        paired = [{**prediction, 'genuineProbability': 1 - evidence['probability']}
                  for prediction, evidence in zip(first, second, strict=True)]
        candidates.append({'head': head, 'validation': by_call(validation, paired)})
    write_json(output, {'main': old['policy'], 'thresholds': old['thresholds'], 'candidates': candidates})
    print(f'Synthetic veto forecasts: {len(candidates)} profiles, {len(validation)} views, {len(first)} windows each', flush=True)


def freeze(main, veto, policy_path, output):
    old, _ = validate_pair(main, veto)
    calibrated = read_json(policy_path)
    confidence = calibrated['confidence']
    if not .5 <= confidence <= 1:
        raise ValueError('Invalid genuine veto confidence')
    policy = {**old['policy'], 'genuineVeto': {'confidence': confidence}}
    head = calibrated['head']
    if head['segments'] not in (2, 3) or len(head['scam']['weights']) != len(old['scam']['weights']):
        raise ValueError('Invalid genuine veto head')
    context = {**old['context'], 'veto': head}
    policy_hash = sha256(json.dumps(policy, sort_keys=True, separators=(',', ':')).encode()).hexdigest()
    digest = sha256((file_hash(main / 'heads.json') + file_hash(veto / 'heads.json') + file_hash(policy_path)
                     + file_hash(ROOT / 'scripts/stage16-veto-calibrate.mjs')
                     + file_hash(ROOT / 'src/detect/live-call.ts') + policy_hash).encode()).hexdigest()
    output.mkdir(parents=True, exist_ok=False)
    for asset in ASSETS:
        target = output / asset
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(main / asset, target)
    write_json(output / 'heads.json', {**old, 'configHash': digest, 'context': context, 'policy': policy})
    manifest = bundle_manifest(output, read_json(main / 'manifest.json')['modelId'], digest)
    if manifest['totalBytes'] > CONFIG['downloadLimitBytes']:
        raise ValueError('The shared-encoder bundle exceeds the download budget')
    write_json(output / 'manifest.json', manifest)
    verify_bundle(output)
    write_json(output.parent / 'calibration.json', {**{key: value for key, value in calibrated.items() if key != 'head'},
               'segments': head['segments'], 'bytes': manifest['totalBytes'],
               'modelSha256': file_hash(output / ASSETS[-1]), 'headsSha256': file_hash(output / 'heads.json'),
               'manifestSha256': file_hash(output / 'manifest.json'), 'policySha256': policy_hash})
    print(f'Shared-encoder genuine veto bundle: {manifest["totalBytes"]} bytes', flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('phase', choices=('forecast', 'freeze'))
    parser.add_argument('--main', type=Path, required=True)
    parser.add_argument('--veto', type=Path, required=True)
    parser.add_argument('--work', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    (forecast if args.phase == 'forecast' else freeze)(args.main, args.veto, args.work, args.output)
