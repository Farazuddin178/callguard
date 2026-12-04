# CallGuard classifier training

## Stage 13 partial fine-tuning

The trainer compares the pinned multilingual E5-small and MiniLM-L12 artifacts. It keeps the pruned input embeddings and lower transformer blocks fixed. ONNX Runtime computes the frozen boundary once per example and augmented view. Packed float16 memory-mapped caches store only the synthetic training activations. Length-bucketed batches keep padding work low. PyTorch updates the top four blocks by default, a learned mix of masked mean and first-token pooling, and the scam and multi-label category heads. The loss is class-weighted binary cross-entropy plus half the weighted category loss. Early stopping restores the best validation-loss checkpoint.

Call inference uses up to 64 tokens of recent context. Messages use the first 128 tokens. The trainer builds ASR variants with short windows, filler drops, punctuation removal, homophones and script switches. Explicit negation and reporting context are kept when cropping. Genuine near misses cover English, Devanagari Hindi and romanised Hindi. The 684-row validation dataset has 57 independent scenario groups across both forms, all scripts and 19 categories. Whole groups stay within early stopping, sigmoid calibration or threshold selection. Each partition has 228 rows, including 114 genuine rows. Red requires at least 95% precision and at most 3% genuine red in threshold validation.

Training excludes normalized exact matches and unique character 4/5-gram Jaccard overlaps of at least 0.82 against every held-out set and between training and validation. The audit also screens augmented views and keeps paired validation groups together. It writes numerical counts and any overlapping IDs. The seven held-out sets supply the final evaluation and parity fixtures only.

The ONNX exporter keeps int8 projection weights and uses fixed per-channel weight dequantization with floating-point activations. This removes the runtime-dependent dynamic activation quantization that affected earlier parity. The trainer writes fine-tuned weights back to the checked graph and fits probability calibration from single-example CPU predictions on those exact exported bytes. Requantization may change probabilities from the PyTorch checkpoint. The shared JS runtime uses the same pooling mix and 64/128-token limits. The browser requires binary and category probability differences within 0.01 on WASM and reports the maximum differences for both WASM and the preferred backend.

The original tokenizer IDs still address the compact embedding matrix through an integer Gather. The trainer keeps training and augmentation tokens, special tokens, and corpus tokens within the 40 MB budget. It records remap coverage and checks numerical parity on windows with all tokens retained before fine-tuning. The upstream model and corpus downloads are pinned by SHA-256. The corpora supply only vocabulary counts. [E5 model card](https://huggingface.co/intfloat/multilingual-e5-small) · [MiniLM model card](https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2) · [ONNX Runtime quantization](https://onnxruntime.ai/docs/performance/model-optimizations/quantization.html) · [Leipzig corpora](https://wortschatz.uni-leipzig.de/en/download/)

### Four-layer baseline reproduction

Use Python 3.13 and Node 22. The requirements pin the PyTorch 2.6 CPU wheel. On the i7-6600U start with two threads, batch size 16 and four trainable layers. The default budget is 60 minutes per candidate, excluding the shared first download and leakage audit. The trainer reserves 90 seconds for export and evaluation and stops between batches. It can export the best completed epoch if the budget runs out after that checkpoint. The reviewer machine’s actual wall time remains to be measured. The cache stores packed activations on disk. Leave several GB of workspace disk space. [PyTorch CPU wheels](https://pytorch.org/get-started/previous-versions/) · [Android SDK/JDK setup](../android/README.md#build-and-install-on-windows)

```powershell
npm ci
npx playwright install chromium
python -m venv .venv-training
$stage13Python = '.\.venv-training\Scripts\python.exe'
& $stage13Python -m pip install -r training/requirements-stage13.txt
& $stage13Python -m unittest discover -s training -p 'test_*.py'
& $stage13Python training/stage13.py check --audit
& $stage13Python training/stage13.py fit --smoke --max-minutes 8
& $stage13Python training/stage13.py fit --top-layers 4 --threads 2 --batch-size 16 --max-minutes 60
```

The smoke uses 48 training views per candidate and writes `.stage13-work/smoke/<candidate>/smoke.json`. The full fit writes `manifest.json`, `onnx/model_quantized.onnx`, tokenizer metadata, `heads.json`, `training.json`, `calibration.json`, `parity.json` and `predictions.json` under each `.stage13-work/candidates/<candidate>/`. It also updates `comparison.json`, `data-counts.json` and `leakage.json`. Checkpoint selection and calibration are independent of all seven holdouts. A 2- or 6-layer experiment uses `--top-layers 2` or `--top-layers 6` and `--candidate e5-small` or `--candidate minilm-l12`. Preserve the original candidate directory and comparison report before an experiment, or pass `--work-dir` before `fit` for a separate run.

```powershell
foreach ($candidate in 'e5-small', 'minilm-l12') {
    $bundle = ".stage13-work/candidates/$candidate"
    & $stage13Python training/stage13.py check --bundle $bundle
    node --disable-warning=ExperimentalWarning --experimental-strip-types scripts/eval-stage13.mjs "$bundle/predictions.json" $bundle "$bundle/gate.json"
    $env:CALLGUARD_STAGE13_BROWSER = '1'
    $env:CALLGUARD_STAGE13_BUNDLE = (Resolve-Path $bundle).Path
    try { npx playwright test tests/e2e/semantic-parity.spec.ts --project=chromium } finally {
        Remove-Item Env:CALLGUARD_STAGE13_BROWSER, Env:CALLGUARD_STAGE13_BUNDLE
    }
}
```

The evaluator prints per-category rules-only, model-only and combined metrics, red-source counts, and the rule score, model score, probability and category IDs for each failed row. Every held-out set must reach at least 90% scam recall and at most 10% genuine red, with the delivery/IVR regression windows below red. The browser writes `parity-result.json`. These commands benchmark candidate files in place. Keep `public/scam-model/` and the Android release pin empty while gates fail. Android benchmark builds accept a debug-only manifest. [Build and measure both candidates on the OnePlus](../android/README.md#benchmark-both-stage-13-encoders)

These commands verify the local builds. The tactic and live-call review below controls which bundle can be staged as the default.

```powershell
npm test
npm run build
npm run build:android-detect
npm run build:android-detect -- --check
npm run build:android-semantic
Push-Location android
try { .\gradlew.bat :app:testDebugUnitTest :app:assembleDebug :app:checkReleaseEvalIsolation } finally { Pop-Location }
```

Builds produce `dist/` and `android/app/build/outputs/apk/debug/app-debug.apk`. The baseline reports are recorded in the evidence log. [Stage 13 evidence](../docs/evidence/README.md#stage-13-review--partial-fine-tuning)

## Stage 13 tactic and live-call review

E5-small is the review base. The four-layer fit and its window report are preserved. The six-layer fit uses a separate work directory. The policy scripts freeze the validation selections in new files before scoring either holdout. Existing reports can be read directly for review.

Both frozen variants passed the six legacy gates and failed the noisy-ASR recall and held-out genuine-call red gates. Neither accumulation sweep qualified on validation. The default remains TF-IDF. [Results](../docs/evidence/README.md#stage-13-review--tactic-agreement-and-live-calls)

Tactic agreement requires a Careful binary score and a confident pair of distinct tactics. The fixed confidence grid is ranked on the 228 threshold-validation windows by scam reds, then fewer genuine reds. Tactic validation caps genuine red at 5%. The call sweep uses 84 independent validation calls and a 10% genuine-call red cap. It compares the current per-window policy with a fixed grid of 2–4 supporting finalized segments among the last 2–5, scored within 60 seconds. A sweep that cannot meet its cap, or whose best operating point is the baseline, produces no accumulation candidate.

The guards score rolling text with rules and score each latest ASR segment with the model. The shared accumulator accepts finalized segments, rejects duplicate windows, and clears its state at session end or Android capture restart. The call replay uses the same scoring code and reports elapsed window timestamps. A replay median measures time to the first red window.

### Historical tactic and accumulation commands

Use Node 22 and the pinned Python 3.13 environment. If the environment is missing, use the dependency install commands under [Four-layer baseline reproduction](#four-layer-baseline-reproduction). Both fits and their reports already exist in this workspace under `.stage13-work/review4-*`, `.stage13-work/review6-*` and `.stage13-work/review6/`. Use a fresh work directory and report prefix for a separate reproduction.

```powershell
$stage13Python = '.\.venv-training\Scripts\python.exe'
$sixRun = '.stage13-work/review6'
New-Item -ItemType Directory -Force $sixRun | Out-Null
foreach ($asset in 'upstream', 'corpus') {
    if ((Test-Path ".stage13-work/$asset") -and -not (Test-Path "$sixRun/$asset")) {
        Copy-Item -LiteralPath ".stage13-work/$asset" -Destination $sixRun -Recurse
    }
}
& $stage13Python training/stage13.py --work-dir $sixRun fit --candidate e5-small --top-layers 6 --threads 2 --batch-size 16 --max-minutes 60
```

The six-layer fit writes its separate bundle under `.stage13-work/review6/candidates/e5-small/` and its fit summary to `.stage13-work/review6/comparison.json`.

Use `$candidate = '.stage13-work/candidates/e5-small'` and a `review4` prefix for the preserved four-layer baseline. Freeze tactics and the accumulation decision before evaluating holdouts for a fresh variant.

```powershell
$flags = @('--disable-warning=ExperimentalWarning', '--experimental-strip-types')
$candidate = '.stage13-work/review6/candidates/e5-small'
$report = '.stage13-work/review6'
$val = 'data/stage13-calls-validation.jsonl'
$held = @('data/stage13-calls-holdout-a.jsonl', 'data/stage13-calls-holdout-b.jsonl')
& $stage13Python training/stage13.py check --bundle $candidate
& $stage13Python training/stage13_review.py $candidate "$report-validation.json"
node @flags scripts/stage13-policy.mjs tactics $candidate "$report-validation.json" "$report-tactics.json"
& $stage13Python training/stage13_review.py $candidate "$report-call-validation.json" --calls $val
node @flags scripts/stage13-policy.mjs accumulate $candidate "$report-call-validation.json" "$report-accumulation.json" "$report-tactics.json" $val

node @flags scripts/eval-stage13.mjs "$candidate/predictions.json" $candidate "$report-tactics-gate.json" "$report-tactics.json"
& $stage13Python training/stage13_review.py $candidate "$report-call-holdout.json" --calls @held
node @flags scripts/stage13-policy.mjs evaluate $candidate "$report-call-holdout.json" "$report-tactics-calls.json" "$report-tactics.json" @held
if ((Get-Content "$report-accumulation.json" -Raw | ConvertFrom-Json).eligible) {
    node @flags scripts/stage13-policy.mjs evaluate $candidate "$report-call-holdout.json" "$report-accumulation-calls.json" "$report-accumulation.json" @held
}
```

`*-tactics-gate.json` records seven single-window gates. The window evaluator prints per-category rules-only, model-only and combined tables. `*-tactics-calls.json` records all-call and per-script recall, genuine red and median time to red, plus failed call IDs. An accumulation variant inherits the single-window results of its exact tactic policy and adds its own call report. A completed evaluation with an exit code of 1 records a failed gate. Gate and policy files are write-once for each prefix.

For the real-browser parity and offline checks on an existing candidate bundle, run this with Chromium installed.

```powershell
$env:CALLGUARD_STAGE13_BROWSER = '1'
$env:CALLGUARD_STAGE13_BUNDLE = (Resolve-Path $candidate).Path
try { npx playwright test tests/e2e/semantic-parity.spec.ts --project=chromium } finally {
    Remove-Item Env:CALLGUARD_STAGE13_BROWSER, Env:CALLGUARD_STAGE13_BUNDLE
}
```

The browser writes `parity-result.json` in the candidate bundle. The reviewer can benchmark an unstaged diagnostic bundle with the Android debug-only manifest option. [OnePlus checklist](../android/README.md#verify-on-the-oneplus)

## Stage 13 call-level policy

The live guard scores each ASR segment and uses up to 60 seconds of recent evidence in memory. It can alert on a direct request for an explicit credential, digital arrest, a transfer to a safe or verification account, or a remote-access installation tied to banking or credentials. Other rules require a second tactic group or a distinct model-supported segment. A weak rule paired with another model window still needs at least Careful model support in its own or an adjacent finalized segment. With TF-IDF fallback, separate rule groups can corroborate. A single model window can reach Careful. Red needs either multiple distinct finalized segments above the call cutoff or a binary-red segment plus tactic agreement in a different finalized segment. The web and Android warnings show the rules and model tactics that contributed to the first red, grouped by segment number.

Both frozen E5 policies passed the seven window gates and failed the 10% genuine-call red gate. TF-IDF remains the default. [Call-level results](../docs/evidence/README.md#stage-13-review--call-level-decision-policy)

### Historical live-policy commands

Both model fits and their predictions already exist under `.stage13-work/` in this workspace. The final reports start with `review4-live-isolated` and `review6-live-isolated`. The commands below reproduce the policy reports using the fitted bundles. In a fresh workspace, build the fits first using [Four-layer baseline reproduction](#four-layer-baseline-reproduction) and [the six-layer fit commands](#historical-tactic-and-accumulation-commands). Keep separate output prefixes so each frozen policy is evaluated on its holdouts once.

```powershell
$stage13Python = '.\.venv-training\Scripts\python.exe'
$flags = @('--disable-warning=ExperimentalWarning', '--experimental-strip-types')
$val = 'data/stage13-calls-validation.jsonl'
$held = @('data/stage13-calls-holdout-a.jsonl', 'data/stage13-calls-holdout-b.jsonl')
$variants = @(
    @{ Name = 'review4'; Bundle = '.stage13-work/candidates/e5-small' },
    @{ Name = 'review6'; Bundle = '.stage13-work/review6/candidates/e5-small' }
)
foreach ($variant in $variants) {
    $bundle = $variant.Bundle
    $prior = '.stage13-work/' + $variant.Name + '-tactics.json'
    $report = '.stage13-work/' + $variant.Name + '-live-reproduction'
    & $stage13Python training/stage13.py check --bundle $bundle
    if ($LASTEXITCODE -ne 0) { throw 'Bundle check failed' }
    if (-not (Test-Path $prior)) {
        & $stage13Python training/stage13_review.py $bundle "$report-isolated-validation.json"
        if ($LASTEXITCODE -ne 0) { throw 'Isolated validation export failed' }
        node @flags scripts/stage13-policy.mjs tactics $bundle "$report-isolated-validation.json" $prior
        if ($LASTEXITCODE -ne 0) { throw 'Isolated-window policy freeze failed' }
    }
    & $stage13Python training/stage13_review.py $bundle "$report-validation-predictions.json" --calls $val
    if ($LASTEXITCODE -ne 0) { throw 'Call validation export failed' }
    node @flags scripts/calibrate-live-call.mjs fit $bundle "$report-validation-predictions.json" "$report-policy.json" $prior $val
    if ($LASTEXITCODE -ne 0) { throw 'Validation freeze failed' }
    Get-FileHash "$report-policy.json" -Algorithm SHA256
}
foreach ($variant in $variants) {
    $bundle = $variant.Bundle
    $report = '.stage13-work/' + $variant.Name + '-live-reproduction'
    & $stage13Python training/stage13_review.py $bundle "$report-holdout-predictions.json" --calls @held
    if ($LASTEXITCODE -ne 0) { throw 'Held-out call prediction export failed' }
    node @flags scripts/eval-stage13.mjs "$bundle/predictions.json" $bundle "$report-windows.json" "$report-policy.json"
    node @flags scripts/calibrate-live-call.mjs evaluate $bundle "$report-holdout-predictions.json" "$report-calls.json" "$report-policy.json" @held
}
```

`*-policy.json` records all validation trials, strong-cue checks and fingerprints. `*-windows.json` records six unchanged single-text gates and the revised noisy-ASR gate. `*-calls.json` records the product gate, per-script and genuine-call type counts, median time to red, misses and contributing windows. An evaluation can write a complete report and return exit code 1 when a gate fails. Choose among passing candidates by lower median time to red on the held-out calls. Stage only a candidate that passed both reports.

```powershell
node @flags scripts/stage13-policy.mjs stage $bundle "$bundle/predictions.json" public/scam-model "$report-policy.json" "$report-windows.json" "$report-calls.json"
& $stage13Python training/stage13.py check --bundle public/scam-model
npm run build:android-detect
npm run build:android-detect -- --check
npm run build:android-semantic
Push-Location android
try { .\gradlew.bat :app:testDebugUnitTest :app:assembleDebug :app:checkReleaseEvalIsolation } finally { Pop-Location }
```

Run the live-guard browser smoke with `npx playwright test tests/e2e/guard.spec.ts --project=chromium -g 'a guarded call shows the microphone'` from the repository root.

### Reviewer commands

The context round reuses the six-layer E5 graph. Start with the existing `.stage13-work/review6/candidates/e5-small` bundle and `review6-tactics.json`. The commands fit one set of contextual heads and three logistic aggregators, using only training-call rows for coefficients. Isolated scoring is a validation control. The selected two- or three-segment input is capped at 64 tokens.

```powershell
$bundle = '.stage13-work/review6/candidates/e5-small'
$p = '.stage13-work/context6'
$policy = "$p-frozen.json"
$flags = @('--disable-warning=ExperimentalWarning','--experimental-strip-types')
$train = @('data/stage13-calls-train-a.jsonl','data/stage13-calls-train-b.jsonl')
$val = 'data/stage13-calls-validation.jsonl'
$inspected = @('data/stage13-calls-holdout-a.jsonl','data/stage13-calls-holdout-b.jsonl')
$sealed = 'data/stage13-calls-holdout-c.jsonl'
$seal = 'f6fa98035a0e9b998a5158600ff16341e4e0474fcd587bc7d4b6372fb9d06957'
if ((Get-FileHash $sealed).Hash.ToLowerInvariant() -ne $seal) { throw 'Holdout seal mismatch' }
python training/stage13_context.py fit-heads $bundle "$p-heads.json" @train --training-predictions "$p-train.json"
python training/stage13_context.py predict $bundle "$p-heads.json" "$p-validation.json" $val
node @flags scripts/context-call.mjs prefixes "$p-prefixes.json" $bundle "$p-heads.json" "$p-train.json" @train
python training/stage13_context.py fit-aggregators "$p-prefixes.json" "$p-aggregators.json"
node @flags scripts/context-call.mjs calibrate "$p-calibration.json" $bundle "$p-heads.json" "$p-validation.json" "$p-aggregators.json" .stage13-work/review6-tactics.json $val
$configHash = python -c "import sys; sys.path.insert(0,'training'); from stage13_bundle import config_hash; print(config_hash())"
node @flags scripts/context-call.mjs choose $policy $seal $configHash "$p-calibration.json"
$count = (Get-Content $policy -Raw | ConvertFrom-Json).context.segments
node @flags scripts/eval-stage13.mjs "$bundle/predictions.json" $bundle "$p-windows.json" $policy
python training/stage13_context.py predict $bundle "$p-heads.json" "$p-inspected-predictions.json" @inspected --segments $count
node @flags scripts/context-call.mjs evaluate "$p-inspected.json" $policy "$p-inspected-predictions.json" @inspected
```

The sealed evaluation runs once per workspace after the source and operating point are frozen. Use the existing reports and receipts if a result already exists.

```powershell
python training/stage13_context.py predict $bundle "$p-heads.json" "$p-sealed-predictions.json" $sealed --segments $count --sealed-policy $policy
node @flags scripts/context-call.mjs evaluate "$p-sealed.json" $policy "$p-sealed-predictions.json" $sealed
```

Exit code 1 from an evaluation with a written report means a gate failed. The inspected sets are diagnostic. The approved beta can be reproduced from the original reports without replaying the sealed set.

```powershell
node @flags scripts/context-call.mjs stage-beta public/scam-model $bundle $policy "$p-windows.json" "$p-sealed.json"
node --experimental-strip-types scripts/score-texts.mjs --in <input-jsonl> --out <new-output-json>
```

The reviewer tool accepts string `id` and `text` fields. It uses the staged single-text head and WASM on this computer. It writes scores and categories without including input text.

## TF-IDF fallback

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

The trainer fits vocabulary, IDF and coefficients from the 318 original and fallback training scripts. Within each cross-validation fold it counts occurrences with each vectorizer's analyzer on the fold's training rows. It ranks terms by descending corpus frequency, breaks ties alphabetically and assigns alphabetical indices to the 3,500 selected character terms and 1,000 selected word terms. TF-IDF fits against those fixed vocabularies. After cross-validation the trainer repeats the procedure on the full training set and exports a 158,177-byte model with 4,500 features. The model JSON contains versioned settings, indices, weights and the SHA-256 of the training file with LF line endings. The parity fixture contains three scam and three safe training texts each for English, romanised Hindi and Devanagari Hindi, with probabilities from scikit-learn. [Training scripts](../data/train.jsonl) · [Model JSON](../src/detect/model-weights.json) · [Parity fixture](../tests/fixtures/model-parity.json)

The [130 held-out scripts](../data/test.jsonl) are read for reporting after fitting and export. The trainer writes both files with sorted keys and eight significant digits for each float. The [CI job](../.github/workflows/ci.yml) tests vocabulary selection, regenerates both exports in a separate directory and requires exact metadata, IDs and vocabulary indices. Its floating-point comparison allows a relative tolerance of 1e-7 and an absolute tolerance of 1e-8.

## Classifier metrics at probability 0.5

| Metric | Stratified 5-fold CV mean ± SD | Held-out test |
| --- | ---: | ---: |
| Accuracy | 75.75% ± 7.29 pp | 85.38% |
| Precision | 75.79% ± 8.78 pp | 89.66% |
| Recall | 75.96% ± 8.84 pp | 80.00% |
| F1 | 75.67% ± 7.75 pp | 84.55% |
| ROC AUC | 0.8382 ± 0.0682 | 0.9456 |
| False-positive rate | 24.30% ± 8.49 pp | 9.23% |

On the held-out set, the standalone classifier had 52 true positives, 6 false positives, 59 true negatives and 13 false negatives. ROC AUC uses the ranked probabilities across thresholds. Both datasets are synthetic and the CV results vary across folds. Speakerphone performance also depends on the device and transcript quality.

## Guard red alerts at risk score 70

The TF-IDF fallback contributes up to 20 points. Its red alerts require a rule hit. The primary set (65 scams and 65 genuine scenarios), paraphrase challenge (33 and 33), Stage 10 set (12 and 12), follow-up (9 and 12), second-probe characterization (12 and 12), and Stage 12 message probe (36 and 30) pass their combined gate of at least 90% recall and at most 10% false-positive rate. The message probe also requires zero genuine red alerts. Run `npm run test:eval` for the reports. [Evaluation test](../tests/eval.test.ts) · [Message probe](../data/message-probe.jsonl)
## Stage 16 live-call head refit

The trainer fits the live scam and tactic heads against the existing quantized E5 encoder on 2 CPU threads. The 3 independent corpus batches contain 351 training calls and 81 validation calls. It checks 13 repository evaluation sets for duplicate and near-duplicate speech before fitting. Calibration uses only the validation calls, replayed with their original timing, shorter finals and longer genuine streams.

Use the approved Stage 13 bundle from main at `25450c5` as `$base`. The prepared splits and encoding checkpoints live under `$work` so retries can resume local inference.

```powershell
$work = '.stage13-work/stage16-fit'
$base = '<path to the approved Stage 13 bundle>'
python training/stage13.py --work-dir $work fit-call-heads --base $base --max-minutes 20
node --experimental-strip-types scripts/stage16-prefixes.mjs "$work/train.json" "$work/validation.json" "$work/forecasts.json" "$work/prefixes.json"
python training/stage13.py --work-dir $work fit-call-policy --base $base --output .stage13-work/stage16-bundle
```

The policy fit writes the candidate manifest and `$work/calibration.json`. The 3-segment fit reached 61/69 scam and 6/96 genuine reds on validation. The cached `--binary-profile prior` comparison reached 60/69 and 5/96 using a 50% blend with the approved binary head. The 3-segment refit was staged at 39,899,556 bytes with 0 encoder changes. Score it with `scripts/eval-captions.mjs --bundle .stage13-work/stage16-bundle --summary-only`. [Stage 16 evidence](../docs/evidence/README.md#stage-16-live-call-model)

### Stage 16 top-layer trials

The top-layer trial starts from the verified Stage 16 heads-only bundle. It uses 6,405 audited contextual windows and 1,536 Stage 13 rehearsal messages. Rehearsal fits the encoder to the approved message logits with the approved message heads and pooling fixed. The selected encoder is exported as int8 weights and the call heads and operating point are refit on its deployed ONNX output. The 12% synthetic validation genuine-alert limit was fixed before real-call replay.

```powershell
$work = '.stage13-work/stage16-tail4'
$base = '<path to the verified heads-only Stage 16 bundle>'
python training/stage13.py --work-dir $work fit --call-base $base --top-layers 4 --threads 2 --batch-size 32 --max-minutes 60
python training/stage13.py --work-dir "$work/context" fit-call-heads --base "$work/base" --segments 3
node --experimental-strip-types scripts/stage16-prefixes.mjs "$work/context/train.json" "$work/context/validation.json" "$work/context/forecasts.json" "$work/context/prefixes.json"
python training/stage13.py --work-dir "$work/context" fit-call-policy --base "$work/base" --output "$work/review-bundle" --genuine-limit .12
```

The 60-minute candidate budget reserves 10 minutes for export and calibration. Use a separate work directory and `--top-layers 6` for the six-layer trial.

The 4- and 6-layer fits and calibration took 959.8 s and 1,181.1 s. Both reached 61/69 scam and 11/96 genuine reds on synthetic validation.

### Stage 16 shared-encoder genuine veto

The 2-segment and 3-segment veto heads use the approved encoder. The synthetic calibration replays 384 views and 5,643 windows per profile, with a 2-scam tolerance against the primary model. The selected 3-segment head used a threshold of 0.5031720865521523, with 66/69 scam and 60/96 genuine reds versus 67/69 and 74/96 for the primary model. The 2-segment profile reached 66/69 and 67/96. Fitting and calibration took 28.5 s using the cached head and embeddings. [Development comparisons](../docs/evidence/README.md#stage-16-recall-first-continuation)

```powershell
$main = '<path to the approved Stage 13 bundle>'
$refit = '<path to the Stage 16 heads-only bundle>'
$work = '.stage13-work/stage16-fit'
python training/stage16_veto.py forecast --main $main --veto $refit --work $work --output "$work/veto-forecasts.json"
node --experimental-strip-types scripts/stage16-veto-calibrate.mjs "$work/validation.json" "$work/veto-forecasts.json" "$work/veto-policy.json"
python training/stage16_veto.py freeze --main $main --veto $refit --work "$work/veto-policy.json" --output "$work/veto-bundle"
```

| Development candidate | Caption scam / genuine red | C scam / genuine red | D scam / genuine red | E scam / genuine red |
| --- | ---: | ---: | ---: | ---: |
| Main | 34/36 / 16/20 | 44/54 / 11/54 | 44/54 / 4/54 | 46/54 / 2/54 |
| Heads-only refit | 18/36 / 4/20 | 42/54 / 9/54 | 40/54 / 2/54 | 47/54 / 1/54 |
| Four tuned layers | 22/36 / 3/20 | 44/54 / 9/54 | 45/54 / 3/54 | 47/54 / 1/54 |
| Six tuned layers | 23/36 / 5/20 | 47/54 / 12/54 | 46/54 / 3/54 | 47/54 / 1/54 |
| Shared-encoder veto | 33/36 / 13/20 | 44/54 / 11/54 | 44/54 / 3/54 | 46/54 / 1/54 |

The frozen 39,861,832-byte veto reached the 32/36 recall target and exceeded the 4/20 genuine-red limit. It matched main on all 6 message sets and 3 noisy-ASR counts. This continuation used 0 new sub-agents and reused the corpus authored by 3 sub-agents. [Frozen hashes](../docs/evidence/README.md#stage-16-recall-first-continuation)

## Stage 17 ASR rule and fallback update

`python training/train.py` refits the TF-IDF fallback on 376 examples after adding 21 synthetic harmful requests and 21 genuine near-misses. It exports 158,591 bytes and 18 parity fixtures. The standalone classifier reached 83.08% held-out accuracy and 0.9328 ROC AUC. Rules with the fallback retained 167/167 scam reds and 0/164 genuine reds across the six fixed text sets.

The grounding gate was calibrated on the two synthetic call validation sets and rejected after replay. It returned 43/59 scam and 18/36 genuine reds on real dev and 36/54, 34/54 and 38/54 scam reds on C, D and E. With the Stage 16 veto restored, real dev returned 50/59 scam and 21/36 genuine reds. Holdouts C, D and E returned 44/54, 44/54 and 47/54 scam reds, with 11/54, 3/54 and 1/54 genuine reds. The E5 message probe (36/36 scam, 3/30 genuine red) and noisy ASR (34/45 scam red, 42/45 Careful or above, 0/45 genuine red) matched main. The model bundle also matched main. [Replay results and hash method](../docs/evidence/README.md#stage-17-real-call-accuracy-part-2)

## Stage 19 message fallback

`python training/train.py` refits the TF-IDF fallback on 400 examples after adding 12 synthetic scams and 12 genuine near-misses in English, Devanagari Hindi and romanised Hindi. It exports 158,043 model bytes and 18 scikit-learn parity cases. The standalone classifier reached 0.9288 ROC AUC on the fixed evaluation set. The approved E5 model weights and calibration stay pinned. The reviewer’s 60 messages stay outside training and the repository. [Stage 19 results](../docs/evidence/README.md#stage-19-website-message-checks)

| Component | SHA-256 |
| --- | --- |
| Fallback training data | `81869e109740188b9ec2deaef5302e77f75fc47a03a2542b8666152b8b255d2b` |
| Fallback weights | `03ed08f3235fe00d3f25ef7311fe959ca20fd650933a30229ade0795fc78ca94` |
| Shared scoring and replay source | `56ca6c340d09d0cba0432eb1d216828d3695d618d5cd4c2d2935a67ceb3aef8e` |
| Restored Stage 16 live policy source | `7b145a596aba1d5542f3c33ae57ab17753848b420f7dbdae0882a94b1febb88d` |
