"""Stage 13 dataset boundaries and model artifact integrity checks."""

from hashlib import sha256
import json
from pathlib import Path
import re
import unicodedata


ROOT = Path(__file__).resolve().parent.parent
CONFIG_PATH = Path(__file__).with_name('stage13-config.json')
CONFIG = json.loads(CONFIG_PATH.read_text(encoding='utf8'))
PUBLIC = ROOT / 'public' / 'scam-model'
ASSETS = ('config.json', 'tokenizer.json', 'tokenizer_config.json', 'onnx/model_quantized.onnx')
HELD_OUT_NAMES = ('test', 'paraphrase', 'stage10-probe', 'stage10-followup', 'stage10-second',
                  'message-probe', 'stage13-asr')


def read_json(path):
    return json.loads(path.read_text(encoding='utf8'))


def write_json(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(',', ':'), allow_nan=False) + '\n',
                    encoding='utf8', newline='\n')


def file_hash(path):
    with path.open('rb') as stream:
        return sha256_chunks(iter(lambda: stream.read(1024 * 1024), b''))


def sha256_chunks(chunks):
    result = sha256()
    for chunk in chunks:
        result.update(chunk)
    return result.hexdigest()


def training_paths():
    data = ROOT / 'data'
    return [data / 'train.jsonl', *sorted(data.glob('stage13-train*.jsonl'))]


def config_hash():
    training = ROOT / 'training'
    files = [CONFIG_PATH, training / 'requirements-stage13.txt', training / 'requirements.txt',
             training / 'stage13.py', training / 'stage13_bundle.py', training / 'stage13_encoder.py',
             training / 'stage13_data.py', training / 'stage13_finetune.py',
             *training_paths(), ROOT / 'data' / 'stage13-validation-ft.jsonl']
    return sha256_chunks(chunk for path in files for chunk in (
        str(path.relative_to(ROOT).as_posix()).encode('utf8') + b'\0',
        path.read_bytes().replace(b'\r\n', b'\n') + b'\0',
    ))


def dataset(path):
    rows = []
    for index, line in enumerate(path.read_text(encoding='utf8').splitlines(), start=1):
        row = json.loads(line)
        if not (row.keys() == {'id', 'lang', 'text', 'label', 'categories', 'source'}
                and re.fullmatch('[a-z0-9-]+', row['id']) and row['lang'] in {'en', 'hi'}
                and row['text'].strip() and row['label'] in {'scam', 'safe'}
                and isinstance(row['categories'], list) and (row['categories'] or row['label'] == 'safe')
                and set(row['categories']) <= set(CONFIG['categories'])
                and row['source'] in ({'synthetic-from-public-reports'} if row['label'] == 'scam'
                                      else {'synthetic-safe', 'synthetic-genuine'})):
            raise ValueError(f'Invalid row in {path.name} line {index}')
        rows.append(row)
    if not rows:
        raise ValueError(f'Empty dataset: {path.name}')
    return rows


def data_splits():
    train = [row for path in training_paths() for row in dataset(path)]
    validation = dataset(ROOT / 'data' / 'stage13-validation-ft.jsonl')
    held_out = {name: dataset(ROOT / 'data' / f'{name}.jsonl') for name in HELD_OUT_NAMES}
    seen_ids = set()
    seen_texts = {}
    for name, rows in [('train', train), ('validation', validation), *held_out.items()]:
        for row in rows:
            text = ' '.join(unicodedata.normalize('NFKC', row['text']).casefold().split())
            if row['id'] in seen_ids:
                raise ValueError(f'Duplicate ID: {row["id"]}')
            if name in held_out:
                if text in seen_texts and seen_texts[text] != name:
                    raise ValueError(f'Cross-holdout duplicate text at {row["id"]}')
                seen_texts[text] = name
            seen_ids.add(row['id'])
    return train, validation, held_out


def describe_files(bundle):
    return [{'path': name, 'bytes': (bundle / name).stat().st_size,
             'sha256': file_hash(bundle / name)} for name in (*ASSETS, 'heads.json')]


def bundle_manifest(bundle, model_id, training_hash=None):
    files = describe_files(bundle)
    return {'schemaVersion': CONFIG['schemaVersion'], 'configHash': training_hash or config_hash(), 'modelId': model_id,
            'files': files, 'totalBytes': sum(file['bytes'] for file in files)}


def verify_bundle(bundle):
    manifest = read_json(bundle / 'manifest.json')
    heads = read_json(bundle / 'heads.json')
    candidates = {candidate['modelId']: candidate for candidate in CONFIG['candidates'].values()}
    contextual_hash = heads['configHash'] if 'context' in heads else None
    if manifest['modelId'] not in candidates or manifest != bundle_manifest(bundle, manifest['modelId'], contextual_hash):
        raise ValueError(f'Bundle contents or training config hash differ: {bundle}')
    if not 0 < manifest['totalBytes'] <= CONFIG['downloadLimitBytes']:
        raise ValueError(f'Model bundle exceeds download budget: {manifest["totalBytes"]} bytes')
    if heads['schemaVersion'] != CONFIG['schemaVersion'] or heads['configHash'] != manifest['configHash']:
        raise ValueError(f'Heads metadata differs from manifest: {bundle}')
    expected_prefix = candidates[manifest['modelId']]['prefix']
    if heads['input'] != {'prefix': expected_prefix, 'maxTokens': CONFIG['maxTokens'],
                          'callMaxTokens': CONFIG['callMaxTokens']}:
        raise ValueError(f'Heads tokenization metadata differs: {bundle}')
    if not 0 <= heads['meanWeight'] <= 1:
        raise ValueError(f'Invalid learned pooling weight: {bundle}')
    thresholds = heads['thresholds']
    if not 0 < thresholds['careful'] < thresholds['red'] <= 1:
        raise ValueError(f'Invalid calibrated thresholds: {bundle}')
    if [head['id'] for head in heads['categories']] != CONFIG['categories']:
        raise ValueError(f'Category labels differ from training config: {bundle}')
    dimension = read_json(bundle / 'config.json')['hidden_size']
    if any(len(head['weights']) != dimension for head in [heads['scam'], *heads['categories']]):
        raise ValueError(f'Head dimensions differ from encoder: {bundle}')
    if 'context' in heads:
        context = heads['context']
        categories = context.get('categories', [])
        ids = {head['id'] for head in categories}
        if (context['segments'] not in (2, 3) or len(ids) != len(categories) or not ids <= set(CONFIG['categories'])
                or any(len(head['weights']) != dimension for head in [context['scam'], *categories])):
            raise ValueError(f'Invalid call head metadata: {bundle}')
    return manifest
