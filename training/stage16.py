"""Refit the live call heads and call aggregator on synthetic ASR speech."""

from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import shutil
from time import perf_counter

import numpy as np
from scipy.special import expit
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler
from threadpoolctl import threadpool_limits

from stage13 import classification_metrics, predictions, rounded_head
from stage13_bundle import ASSETS, CONFIG, HELD_OUT_NAMES, ROOT, bundle_manifest, file_hash, read_json, verify_bundle, write_json
from stage13_context import candidate, context_rows, open_calls
from stage13_data import OVERLAP, near_duplicates, normalize

CALL_TACTICS = tuple(CONFIG['categories'][:10])
ACTION_HEADS = set(CALL_TACTICS) - {'urgency', 'parcel', 'service-disruption'}
# Call-wide peaks and density made the learner score longer genuine streams
# as riskier. Train on recent confidence and the two clean corroborators.
DURATION_FEATURES = {'max', 'secondMax', 'mean', 'above35', 'above60', 'above80', 'maxAction', 'modeledWindows'}
SCRIPTS = {'en': 'en', 'hi-deva': 'hi', 'hi-latn': 'hi'}
DATA = ROOT / 'data'
TRAIN = DATA / 'stage16-calls-train.jsonl'
VALIDATION = DATA / 'stage16-calls-validation.jsonl'
LEGACY_TRAIN = [DATA / f'stage13-calls-train-{letter}.jsonl' for letter in 'ab']
LEGACY_VALIDATION = DATA / 'stage13-calls-validation.jsonl'


def validate_calls(calls):
    ids = set()
    for call in calls:
        cid, script, label, windows = (call[key] for key in ('id', 'script', 'label', 'windows'))
        if cid in ids or script not in SCRIPTS or call['lang'] != SCRIPTS[script] or label not in {'safe', 'scam'}:
            raise ValueError(f'Invalid call metadata: {cid}')
        ids.add(cid)
        last = -1
        for window in windows:
            if type(window['ms']) is not int or window['ms'] <= last or not window['text'].strip():
                raise ValueError(f'Invalid speech window: {cid}')
            last = window['ms']
        if cid.startswith('s16-'):
            expected = 'synthetic-genuine' if label == 'safe' else 'synthetic-from-public-reports'
            if call['source'] != expected or not 5 <= len(windows) <= 12:
                raise ValueError(f'Invalid synthetic call: {cid}')
            for window in windows:
                if (window['label'] not in {'safe', 'scam'} or label == 'safe' and window['label'] != 'safe'
                        or not set(window['categories']) <= set(CONFIG['categories'])
                        or window['label'] == 'scam' and not set(window['categories']) & set(CALL_TACTICS)):
                    raise ValueError(f'Invalid window labels: {cid}')
            if label == 'scam' and not any(w['label'] == 'scam' for w in windows):
                raise ValueError(f'No positive windows: {cid}')


def comparable_rows(calls):
    for call in calls:
        windows = call['windows']
        texts = [' '.join(window['text'] for window in windows)]
        texts.extend(window['text'] for window in windows)
        texts.extend(row['text'] for count in (2, 3) for row in context_rows([call], count))
        for text in set(texts):
            clean = normalize(text)
            if len(clean) >= 28 and len(clean.split()) >= 5:
                yield {'id': call['id'], 'text': clean}


def reference_files():
    return [*sorted(DATA.glob('stage*-calls-holdout-*.jsonl')),
            *(DATA / f'{name}.jsonl' for name in (*HELD_OUT_NAMES, 'stage13-live-strong-validation'))]


def reference_hashes():
    return {file.name: file_hash(file) for file in reference_files()}


def leakage_filter(train, validation):
    references = []
    for file in reference_files():
        rows = open_calls([file])
        values = comparable_rows(rows) if 'windows' in rows[0] else rows
        references.extend({'id': file.name + ':' + row['id'], 'text': row['text']} for row in values)
    left = list(comparable_rows([*train, *validation]))
    pairs = near_duplicates(left, references)
    removed = {pair['row'] for pair in pairs}
    remaining_val = [call for call in validation if call['id'] not in removed]
    separation = near_duplicates(list(comparable_rows([call for call in train if call['id'] not in removed])),
                                 list(comparable_rows(remaining_val)))
    removed_train = removed | {pair['row'] for pair in separation}
    report = {
        'jaccardThreshold': OVERLAP,
        'sets': {name: sum(pair['reference'].startswith(name + ':') for pair in pairs)
                 for name in sorted({row['id'].split(':')[0] for row in references})},
        'trainingRemoved': sum(call['id'] in removed_train for call in train),
        'validationRemoved': len(validation) - len(remaining_val),
        'trainingValidationMatches': len(separation),
        'excluded': sorted(removed_train),
        'references': reference_hashes(),
    }
    return [call for call in train if call['id'] not in removed_train], remaining_val, report


def fragmented(call):
    """Replay the same speech with short ASR finals, preserving the words and order."""
    finals = []
    for index, window in enumerate(call['windows']):
        words = normalize(window['text']).split()
        width = 5 + index % 3
        parts = [' '.join(words[start:start + width]) for start in range(0, len(words), width)]
        if not parts:
            continue
        if len(parts) > 1 and len(parts[-1].split()) < 3:
            tail = parts.pop()
            parts[-1] += ' ' + tail
        start_ms = call['windows'][index - 1]['ms'] if index else 0
        for part_index, text in enumerate(parts, 1):
            ms = max(finals[-1]['ms'] + 1 if finals else 0,
                     start_ms + (window['ms'] - start_ms) * part_index // len(parts))
            label = window.get('label', 'scam' if call['label'] == 'scam' and index >= len(call['windows']) // 3 else 'safe')
            finale = part_index == len(parts) and label == 'scam'
            finals.append({'ms': ms, 'text': text, 'label': 'scam' if finale else 'safe',
                           'categories': window.get('categories', call['categories']) if finale else []})
    return {**call, 'id': call['id'] + '-asr', 'group': call['id'], 'windows': finals}


def long_genuine(calls):
    """Stress the validation cut with longer streams of independently authored genuine speech."""
    for script in SCRIPTS:
        eligible = [call for call in calls if call['id'].startswith('s16-')
                    and call['script'] == script and call['label'] == 'safe']
        for index, call in enumerate(eligible):
            elapsed = 0
            windows = []
            for offset in range(min(4, len(eligible))):
                neighbor = fragmented(eligible[(index + offset) % len(eligible)])
                windows.extend({**window, 'ms': window['ms'] + elapsed} for window in neighbor['windows'])
                elapsed = windows[-1]['ms'] + 1800
            yield {**call, 'id': call['id'] + '-long', 'group': call['id'], 'windows': windows}


def targets(calls, count):
    binary, tactics, weights = [], [], []
    for call in calls:
        for index, window in enumerate(call['windows']):
            start = max(0, index + 1 - count)
            positives = [part for position, part in enumerate(call['windows'][start:index + 1], start)
                         if call['label'] == 'scam' and window['ms'] - part['ms'] <= 60_000
                         and part.get('label', 'scam' if position >= len(call['windows']) // 3 else 'safe') == 'scam']
            binary.append(bool(positives))
            tactics.append({tag for part in positives for tag in part.get('categories', call['categories'])})
            weights.append((2 if call['id'].startswith('s16-') else 1) / len(call['windows']))
    return binary, tactics, weights


def residual_head(vectors, labels, weights, prior):
    direction = np.asarray(prior['weights'])
    scale = .04
    previous = (vectors @ direction + prior['bias']) * scale
    classifier = LogisticRegression(C=24, class_weight='balanced', max_iter=500, random_state=42)
    classifier.fit(np.column_stack((vectors, previous)), labels, sample_weight=weights)
    base_weight = classifier.coef_[0, -1] * scale
    return rounded_head(classifier.coef_[0, :-1] + base_weight * direction,
                        classifier.intercept_[0] + base_weight * prior['bias'])


def embed_cached(work, encoder, calls, count, batch, label, identity, deadline):
    rows = context_rows(calls, count)
    key = sha256()
    key.update(f'stage16-bucketed-v1:{batch}'.encode())
    key.update(identity['modelSha256'].encode())
    key.update(identity['headsSha256'].encode())
    for row in rows:
        key.update((row['id'] + '\0' + row['text'] + '\0').encode('utf8'))
    path = work / f'{label}-{count}-{key.hexdigest()[:16]}.npy'
    progress = path.with_suffix('.progress.json')
    unique = {row['text']: row for row in rows}
    ordered = sorted(unique, key=lambda text: len(text))
    tokens = [encoder.row_tokens(unique[text]) for text in ordered]
    resume = read_json(progress)['completed'] if progress.is_file() and path.is_file() else 0
    if resume:
        bank = np.load(path, mmap_mode='r+', allow_pickle=False)
        if bank.shape[0] != len(ordered) or not 0 < resume <= len(ordered):
            raise ValueError(f'Invalid encoding checkpoint: {path}')
    else:
        initial = encoder.embed(tokens[:batch])
        bank = np.lib.format.open_memmap(path, mode='w+', dtype=np.float32, shape=(len(ordered), initial.shape[1]))
        bank[:len(initial)] = initial
        resume = len(initial)
    if resume < len(ordered):
        print(f'{label}: {resume}/{len(ordered)} unique contexts encoded', flush=True)
    for start in range(resume, len(ordered), batch):
        if perf_counter() >= deadline:
            bank.flush()
            write_json(progress, {'completed': start})
            raise TimeoutError('Call head fitting reached its time budget')
        end = min(start + batch, len(ordered))
        bank[start:end] = encoder.embed(tokens[start:end])
        if end // 256 > start // 256 or end == len(ordered):
            bank.flush()
            temporary = progress.with_suffix('.tmp')
            write_json(temporary, {'completed': end})
            temporary.replace(progress)
            if end // 1024 > start // 1024 or end == len(ordered):
                print(f'{label}: {end}/{len(ordered)} unique contexts encoded', flush=True)
    indexes = {text: index for index, text in enumerate(ordered)}
    return bank[[indexes[row['text']] for row in rows]]


def speech_views(train, val):
    return {'train': [*train, *(fragmented(call) for call in train if call['id'].startswith('s16-'))],
            'validation': [*val, *(fragmented(call) for call in val), *long_genuine(val)]}


def checked_splits(work, train, val):
    receipt = work / 'leakage.json'
    if receipt.is_file() and all((work / f'{split}.json').is_file() for split in ('train', 'validation')):
        audit = read_json(receipt)
        excluded = set(audit['excluded'])
        cached = speech_views([call for call in train if call['id'] not in excluded],
                              [call for call in val if call['id'] not in excluded])
        if audit.get('references') == reference_hashes() and all(
                read_json(work / f'{split}.json') == rows for split, rows in cached.items()):
            print('Verified audited speech views; reusing the saved splits', flush=True)
            return cached, len(train) - audit['trainingRemoved'], len(val) - audit['validationRemoved']
    train, val, leakage = leakage_filter(train, val)
    splits = speech_views(train, val)
    for split, calls in splits.items():
        write_json(work / f'{split}.json', calls)
    write_json(receipt, leakage)
    return splits, len(train), len(val)


def by_call(calls, scores):
    start = 0
    rows = []
    for call in calls:
        end = start + len(call['windows'])
        rows.append({'id': call['id'], 'windows': scores[start:end]})
        start = end
    return rows


def fit_heads(work, base, counts, max_minutes, profile='fitted'):
    started = perf_counter()
    deadline = started + max_minutes * 60
    work.mkdir(parents=True, exist_ok=True)
    raw_train, raw_val = open_calls([*LEGACY_TRAIN, TRAIN]), open_calls([LEGACY_VALIDATION, VALIDATION])
    validate_calls([*raw_train, *raw_val])
    # The old call shard has many clean script variants. Give the new ASR corpus
    # an extra short-final view without letting augmented rows cross partitions.
    splits, training_calls, validation_calls = checked_splits(work, raw_train, raw_val)
    for split, calls in splits.items():
        print(split, len(calls), sum(len(call['windows']) for call in calls), Counter(call['label'] for call in calls), flush=True)
    original, encoder, identity = candidate(base)
    fitted, forecasts = {}, {}
    prior = {head['id']: head for head in original['categories']}
    for count in counts:
        print(f'Encoding up to {count} finalized segments', flush=True)
        try:
            matrices = {split: embed_cached(work, encoder, calls, count, 8 if split == 'train' else 1, split, identity, deadline)
                        for split, calls in splits.items()}
        except TimeoutError:
            if not fitted:
                raise
            print('Time budget reached; continuing with completed fits', flush=True)
            break
        labels, tags, weights = targets(splits['train'], count)
        with threadpool_limits(limits=1):
            scam = residual_head(matrices['train'], labels, weights, original['context']['scam'])
            category_heads = [{'id': tag, **residual_head(matrices['train'], [tag in row for row in tags], weights, prior[tag])}
                              for tag in CALL_TACTICS if sum(tag in row for row in tags) >= 8]
            if not ACTION_HEADS <= {head['id'] for head in category_heads}:
                raise ValueError('An action head has insufficient training examples')
            approved = original['context']['scam']
            alternatives = {'fitted': scam} if profile == 'fitted' else {
                'retained': approved,
                'blended': rounded_head((np.asarray(scam['weights']) + np.asarray(approved['weights'])) / 2,
                                        (scam['bias'] + approved['bias']) / 2),
            }
            for name, binary in alternatives.items():
                key = f'{count}-{name}'
                fitted[key] = {'segments': count, 'scam': binary, 'categories': category_heads}
                forecasts[key] = {split: by_call(splits[split], predictions(matrix, {'scam': binary, 'categories': category_heads}))
                                  for split, matrix in matrices.items()}
        print(f'{count} segments fitted after {perf_counter() - started:.1f}s', flush=True)
    write_json(work / 'heads.json', {'identity': identity, 'heads': fitted,
                                     'headSeconds': perf_counter() - started, 'data': {
                                         path.name: file_hash(path) for path in [*LEGACY_TRAIN, TRAIN, LEGACY_VALIDATION, VALIDATION]},
                                     'uniqueTrainingCalls': training_calls, 'uniqueValidationCalls': validation_calls})
    write_json(work / 'forecasts.json', forecasts)


def fit_call_model(calls, feature_names):
    prefixes = [prefix for call in calls for prefix in call['prefixes']]
    features = np.asarray([row['values'] for row in prefixes])
    features[:, [index for index, name in enumerate(feature_names) if name in DURATION_FEATURES]] = 0
    labels = [row['actionable'] for row in prefixes]
    weights = [1 / len(call['prefixes']) for call in calls for _ in call['prefixes']]
    with threadpool_limits(limits=1):
        normal = StandardScaler().fit(features, sample_weight=weights)
        classifier = LogisticRegression(C=3, class_weight='balanced', random_state=42, max_iter=600)
        classifier.fit(normal.transform(features), labels, sample_weight=weights)
        matrix = classifier.coef_[0] / normal.scale_
        bias = classifier.intercept_[0] - matrix @ normal.mean_
    return matrix, float(bias)


def choose_policy(calls, features, matrix, bias, genuine_limit=.07):
    forecasts = []
    for call in calls:
        rows = call['prefixes']
        probabilities = expit(np.asarray([row['values'] for row in rows]) @ matrix + bias)
        forecasts.append((call, probabilities))
    choices = []
    for action in (.25, .4, .55, .7, .8):
        for support in (.15, .3, .45, .6):
            groups = {}
            for call, probabilities in forecasts:
                peak = max((1 if row['strong'] else float(p) for row, p in zip(call['prefixes'], probabilities, strict=True)
                            if row['strong'] or row['canEscalate'] and (row['actionRule']
                               or row['maxAction'] >= action and row['cleanSecond'] >= support)), default=0)
                _, before = groups.get(call['group'], (call['label'], 0))
                groups[call['group']] = (call['label'], max(before, peak))
            labels, peaks = zip(*groups.values(), strict=True)
            truth = [int(label == 'scam') for label in labels]
            def safe_cut(values):
                safe = sorted(peak for label, peak in values if label == 'safe')
                allowed = min(len(safe) - 1, max(1, int(genuine_limit * len(safe))))
                return safe[-allowed - 1] + 1e-6 if len(safe) >= 2 else .5

            cut = min(.999999, max(.5, safe_cut(groups.values()),
                                  safe_cut(value for name, value in groups.items() if name.startswith('s16-'))))
            result = classification_metrics(peaks, truth, cut)
            rank = (result['falsePositiveRate'] <= max(.1, genuine_limit), result['recall'] - .5 * result['falsePositiveRate'],
                    result['recall'], -result['falsePositiveRate'], action, support)
            policy = {'version': 2, 'features': features, **rounded_head(matrix, bias),
                      'red': cut, 'careful': min(.4, cut / 2), 'minAction': action, 'minSupport': support}
            choices.append((rank, policy, result))
    return max(choices, key=lambda item: item[0])


def stage_policy(work, base, output, genuine_limit=.07):
    started = perf_counter()
    fit = read_json(work / 'heads.json')
    source = read_json(work / 'prefixes.json')
    candidates = []
    for count, calls in source['modes'].items():
        matrix, bias = fit_call_model(calls['train'], source['features'])
        rank, policy, results = choose_policy(calls['validation'], source['features'], matrix, bias, genuine_limit)
        candidates.append((rank, count, policy, results))
    _, selected, policy, metrics = max(candidates, key=lambda item: item[0])
    original = read_json(base / 'heads.json')
    base_manifest = read_json(base / 'manifest.json')
    if fit['identity']['headsSha256'] != file_hash(base / 'heads.json'):
        raise ValueError('Base heads changed during the experiment')
    if any(file_hash(DATA / name) != digest for name, digest in fit['data'].items()):
        raise ValueError('Trainer input changed after fitting the heads')
    context = fit['heads'][selected]
    sources = [Path(__file__), Path(__file__).with_name('stage13_context.py'),
               ROOT / 'scripts/stage16-prefixes.mjs', ROOT / 'src/detect/call-aggregator.ts',
               ROOT / 'src/detect/live-call.ts', ROOT / 'src/detect/semantic-heads.ts']
    policy_hash = sha256(json.dumps(policy, sort_keys=True, separators=(',', ':')).encode()).hexdigest()
    digest = sha256((''.join(fit['data'].values()) + fit['identity']['headsSha256']
                     + ''.join(file_hash(path) for path in sources)
                     + json.dumps(context, sort_keys=True, separators=(',', ':')) + policy_hash).encode()).hexdigest()
    assembled = {**original, 'configHash': digest, 'context': context, 'policy': {'aggregator': policy}}
    output.mkdir(parents=True, exist_ok=False)
    for asset in ASSETS:
        destination = output / asset
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(base / asset, destination)
    write_json(output / 'heads.json', assembled)
    manifest = bundle_manifest(output, base_manifest['modelId'], digest)
    if manifest['totalBytes'] > CONFIG['downloadLimitBytes']:
        raise ValueError('Candidate exceeds the 40 MB download budget')
    write_json(output / 'manifest.json', manifest)
    verify_bundle(output)
    report = {'segments': context['segments'], 'profile': selected, 'validation': metrics, 'thresholds': {key: policy[key] for key in
              ('red', 'careful', 'minAction', 'minSupport')}, 'configSha256': digest,
              'modelSha256': file_hash(output / ASSETS[-1]), 'headsSha256': file_hash(output / 'heads.json'),
              'policySha256': policy_hash,
              'manifestSha256': file_hash(output / 'manifest.json'), 'modelBytes': manifest['totalBytes'],
              'headSeconds': fit['headSeconds'], 'policySeconds': perf_counter() - started, 'validationGenuineLimit': genuine_limit,
              'validationComparisons': {count: metrics for _, count, _, metrics in candidates}}
    write_json(work / 'calibration.json', report)
    print(report, flush=True)
