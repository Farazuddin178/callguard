# CallGuard classifier training

Use Python 3.13 to match CI. The local exports were built with Python 3.13.2. From the repository root, create and activate a virtual environment, install the pinned dependencies, and run the trainer.

```sh
python -m venv .venv-training
# PowerShell: .\.venv-training\Scripts\Activate.ps1
# Bash or zsh: source .venv-training/bin/activate
pip install -r training/requirements.txt
python -m unittest discover -s training -p 'test_*.py'
python training/train.py
```

The trainer fits TF-IDF character n-grams (2–5) within word boundaries and word unigrams and bigrams. Each vectorizer applies sublinear term frequency and L2-normalizes its feature block. The class-balanced liblinear logistic regression uses seed 42, and training and cross-validation run on one thread. Python and the browser share NFKC normalization, lowercasing, joiner removal and the same token boundaries. The token ranges preserve Hindi and Telugu vowel marks.

The trainer fits vocabulary, IDF and coefficients only from the 432 training scripts. Within each cross-validation fold it counts occurrences with each vectorizer's analyzer on the fold's training rows. It ranks terms by descending corpus frequency, breaks ties alphabetically and assigns alphabetical indices to the 3,500 selected character terms and 1,000 selected word terms. TF-IDF fits against those fixed vocabularies. After cross-validation the trainer repeats the procedure on the full training set and exports a 161,270-byte model with 4,500 features. The model JSON contains versioned settings, indices, weights and the SHA-256 of the training file with LF line endings. The parity fixture contains three scam and three safe training texts for each of the five language/script forms, with probabilities from scikit-learn. [Training scripts](../data/train.jsonl) · [Model JSON](../src/detect/model-weights.json) · [Parity fixture](../tests/fixtures/model-parity.json)

The [180 held-out scripts](../data/test.jsonl) are read for reporting after fitting and export. The trainer writes both files with sorted keys and eight significant digits for each float. Stage 7 was regenerated into a separate directory with Python 3.13.2 and the pinned dependencies. Both exports matched byte for byte. The [CI job](../.github/workflows/ci.yml) tests vocabulary selection, regenerates both exports in a separate directory and requires exact metadata, IDs and vocabulary indices. Its floating-point comparison allows a relative tolerance of 1e-7 and an absolute tolerance of 1e-8.

## Classifier metrics at probability 0.5

| Metric | Stratified 5-fold CV mean ± SD | Held-out test |
| --- | ---: | ---: |
| Accuracy | 77.54% ± 3.10 pp | 88.89% |
| Precision | 76.74% ± 2.67 pp | 90.70% |
| Recall | 79.23% ± 6.30 pp | 86.67% |
| F1 | 77.82% ± 3.56 pp | 88.64% |
| ROC AUC | 0.8748 ± 0.0360 | 0.9433 |
| False-positive rate | 24.05% ± 3.58 pp | 8.89% |

On the held-out set, the standalone classifier had 78 true positives, 8 false positives, 82 true negatives and 12 false negatives. ROC AUC uses the ranked probabilities across thresholds. Both datasets are synthetic and the CV results vary across folds. Speakerphone performance also depends on the device and transcript quality.

## Guard red alerts at risk score 70

The model contributes up to 20 points. Every red alert requires a rule hit. Both modes reached 100% recall and zero red false positives across the primary set (90 scams and 90 genuine scenarios), paraphrase challenge (55 and 55), Stage 10 set (18 and 20), follow-up (15 and 20), and second-probe characterization (20 and 20). Each set has a combined gate of at least 90% recall and at most 10% false-positive rate. Run `npm run test:eval` for the reports. [Evaluation test](../tests/eval.test.ts) · [Second-probe characterization](../data/stage10-second.jsonl)
