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

The trainer fits TF-IDF character n-grams (2–5) within word boundaries and word unigrams and bigrams. Each vectorizer applies sublinear term frequency and L2-normalizes its feature block. The class-balanced liblinear logistic regression uses seed 42, and training and cross-validation run on one thread. Python and the browser share NFKC normalization, lowercasing, joiner removal and the same token boundaries. The token ranges preserve Hindi vowel marks.

The trainer fits vocabulary, IDF and coefficients only from the 300 training scripts. Within each cross-validation fold it counts occurrences with each vectorizer's analyzer on the fold's training rows. It ranks terms by descending corpus frequency, breaks ties alphabetically and assigns alphabetical indices to the 3,500 selected character terms and 1,000 selected word terms. TF-IDF fits against those fixed vocabularies. After cross-validation the trainer repeats the procedure on the full training set and exports a 158,385-byte model with 4,500 features. The model JSON contains versioned settings, indices, weights and the SHA-256 of the training file with LF line endings. The parity fixture contains three scam and three safe training texts each for English, romanised Hindi and Devanagari Hindi, with probabilities from scikit-learn. [Training scripts](../data/train.jsonl) · [Model JSON](../src/detect/model-weights.json) · [Parity fixture](../tests/fixtures/model-parity.json)

The [130 held-out scripts](../data/test.jsonl) are read for reporting after fitting and export. The trainer writes both files with sorted keys and eight significant digits for each float. The [CI job](../.github/workflows/ci.yml) tests vocabulary selection, regenerates both exports in a separate directory and requires exact metadata, IDs and vocabulary indices. Its floating-point comparison allows a relative tolerance of 1e-7 and an absolute tolerance of 1e-8.

## Classifier metrics at probability 0.5

| Metric | Stratified 5-fold CV mean ± SD | Held-out test |
| --- | ---: | ---: |
| Accuracy | 77.33% ± 4.03 pp | 85.38% |
| Precision | 78.08% ± 4.64 pp | 91.07% |
| Recall | 75.88% ± 6.12 pp | 78.46% |
| F1 | 76.87% ± 4.68 pp | 84.30% |
| ROC AUC | 0.8313 ± 0.0339 | 0.9411 |
| False-positive rate | 21.30% ± 4.30 pp | 7.69% |

On the held-out set, the standalone classifier had 51 true positives, 5 false positives, 60 true negatives and 14 false negatives. ROC AUC uses the ranked probabilities across thresholds. Both datasets are synthetic and the CV results vary across folds. Speakerphone performance also depends on the device and transcript quality.

## Guard red alerts at risk score 70

The model contributes up to 20 points. Every red alert requires a rule hit. Both modes reached 100% recall and zero red false positives across the primary set (65 scams and 65 genuine scenarios), paraphrase challenge (33 and 33), Stage 10 set (12 and 12), follow-up (9 and 12), second-probe characterization (12 and 12), and Stage 12 message probe (36 and 30). Each set has a combined gate of at least 90% recall and at most 10% false-positive rate. The message probe also requires zero genuine red alerts. Run `npm run test:eval` for the reports. [Evaluation test](../tests/eval.test.ts) · [Message probe](../data/message-probe.jsonl)
