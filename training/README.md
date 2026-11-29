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

The trainer fits vocabulary, IDF and coefficients only from the 494 training scripts. Within each cross-validation fold it counts occurrences with each vectorizer's analyzer on the fold's training rows. It ranks terms by descending corpus frequency, breaks ties alphabetically and assigns alphabetical indices to the 3,500 selected character terms and 1,000 selected word terms. TF-IDF fits against those fixed vocabularies. After cross-validation the trainer repeats the procedure on the full training set and exports a 160,794-byte model with 4,500 features. The model JSON contains versioned settings, indices, weights and the SHA-256 of the training file with LF line endings. The parity fixture contains three scam and three safe training texts for each of the five language/script forms, with probabilities from scikit-learn. [Training scripts](../data/train.jsonl) · [Model JSON](../src/detect/model-weights.json) · [Parity fixture](../tests/fixtures/model-parity.json)

The [180 held-out scripts](../data/test.jsonl) are read for reporting after fitting and export. The trainer writes both files with sorted keys and eight significant digits for each float. Stage 7 was regenerated into a separate directory with Python 3.13.2 and the pinned dependencies. Both exports matched byte for byte. The [CI job](../.github/workflows/ci.yml) tests vocabulary selection, regenerates both exports in a separate directory and requires exact metadata, IDs and vocabulary indices. Its floating-point comparison allows a relative tolerance of 1e-7 and an absolute tolerance of 1e-8.

## Classifier metrics at probability 0.5

| Metric | Stratified 5-fold CV mean ± SD | Held-out test |
| --- | ---: | ---: |
| Accuracy | 78.14% ± 2.67 pp | 83.89% |
| Precision | 77.84% ± 4.06 pp | 85.88% |
| Recall | 78.96% ± 3.63 pp | 81.11% |
| F1 | 78.29% ± 2.72 pp | 83.43% |
| ROC AUC | 0.8598 ± 0.0208 | 0.9291 |
| False-positive rate | 22.59% ± 4.82 pp | 13.33% |

On the held-out set, the standalone classifier had 73 true positives, 12 false positives, 78 true negatives and 17 false negatives. ROC AUC uses the ranked probabilities across thresholds. Both datasets are synthetic and the CV results vary across folds. Speakerphone performance also depends on the device and transcript quality.

## Guard red alerts at risk score 70

The model contributes up to 20 points. Every red alert requires a rule hit. Both modes reached 100% recall and zero red false positives across the primary set (90 scams and 90 genuine scenarios), paraphrase challenge (55 and 55), Stage 10 set (18 and 20), follow-up (15 and 20), second-probe characterization (20 and 20), and Stage 12 message probe (50 and 40). Each set has a combined gate of at least 90% recall and at most 10% false-positive rate. The message probe also requires zero genuine red alerts. Run `npm run test:eval` for the reports. [Evaluation test](../tests/eval.test.ts) · [Message probe](../data/message-probe.jsonl)
