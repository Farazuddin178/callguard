"""Export validation and multi-window predictions for the Stage 13 policy review."""

import argparse
from pathlib import Path

from stage13 import predictions
from stage13_bundle import ASSETS, ROOT, data_splits, file_hash, read_json, verify_bundle, write_json
from stage13_data import validation_partitions
from stage13_encoder import OnnxEncoder


def predict_rows(encoder, heads, rows):
    scores = predictions(encoder.encode_rows(rows), heads)
    return [{'id': row['id'], **score} for row, score in zip(rows, scores, strict=True)]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('bundle', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--calls', nargs='+', type=Path)
    args = parser.parse_args()
    verify_bundle(args.bundle)
    head_path = args.bundle / 'heads.json'
    graph_path = args.bundle / ASSETS[-1]
    heads = read_json(head_path)
    encoder = OnnxEncoder(graph_path, args.bundle / 'tokenizer.json', heads['input']['prefix'],
                          mean_weight=heads['meanWeight'])
    identity = {'headsSha256': file_hash(head_path), 'modelSha256': file_hash(graph_path)}
    if args.calls:
        import json
        sets = []
        for path in args.calls:
            rows = [json.loads(line) for line in path.read_text(encoding='utf8').splitlines()]
            windows = [{'id': row['id'] + f'-{index}', 'text': window['text']}
                       for row in rows for index, window in enumerate(row['windows'])]
            scores = predict_rows(encoder, heads, windows)
            cursor = 0
            calls = []
            for row in rows:
                end = cursor + len(row['windows'])
                calls.append({'id': row['id'], 'windows': scores[cursor:end]})
                cursor = end
            sets.append({'file': path.name, 'sha256': file_hash(path), 'calls': calls})
        write_json(args.output, {**identity, 'sets': sets})
    else:
        _, validation, _ = data_splits()
        _, _, threshold_rows = validation_partitions(validation)
        # The original fitter records IDs only implicitly. Reuse its audited
        # split and verify the exact threshold-row count before calibration.
        if len(threshold_rows) != read_json(args.bundle / 'calibration.json')['thresholdRows']:
            raise ValueError('Validation rows differ from the fitted threshold split')
        write_json(args.output, {**identity, 'validationSha256': file_hash(ROOT / 'data/stage13-validation-ft.jsonl'),
                                 'rows': predict_rows(encoder, heads, threshold_rows)})


if __name__ == '__main__':
    main()
