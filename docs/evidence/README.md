# CallGuard evidence pack

CallGuard was built for the GeeksforGeeks × OpenAI Build with Codex challenge. The model recorded for this work is **gpt-6.2-sol via Codex CLI 0.172.0**. The original execution notes below identify the Codex tools and repository artifacts used at each stage.

The repo owner's own planning, real-phone speech testing and user testing with family are work outside Codex. The owner will add their account and results. The evidence here reports synthetic tests and records the independent reviewer findings separately.

## Understand

- **Delivered** — Codex looked up and checked the Ministry of Home Affairs figures against the Rajya Sabha answer, traced the senior-citizen case to the Enforcement Directorate report, and used I4C and RBI advisories to describe the scams. It traced the existing foreground microphone and local-processing flow and wrote the audience, speakerphone limits, misuse mitigations, legal note and device risks. [Understand](../understand.md), [app lifecycle](../../src/app.tsx), [privacy requirements](../../AGENTS.md#non-negotiable-privacy-rules).
- **Codex features and model** — gpt-6.2-sol via Codex CLI 0.172.0, using repository instructions in [AGENTS.md](../../AGENTS.md) and web lookup for the public sources.
- **Screenshots** — None captured.

## Plan

- **Delivered** — Codex checked the repository, PR status, CI and the guard preview status. It mapped the eight challenge stages to artifacts, completed work, remaining work and acceptance criteria. It recorded which checks need real phones or external CI. [Plan](../plan.md), [detector PR #1](https://github.com/Farazuddin178/callguard/pull/1), [guard PR #2](https://github.com/Farazuddin178/callguard/pull/2), [baseline CI](https://github.com/Farazuddin178/callguard/actions/runs/45999561441).
- **Codex features and model** — gpt-6.2-sol via Codex CLI 0.172.0, using [AGENTS.md](../../AGENTS.md), local Git reads and GitHub CLI reads for PR and CI evidence.
- **Screenshots** — None captured.

## Build

### Rule engine

- **Delivered** — Vite, React and strict TypeScript scaffold with Tailwind, shadcn/ui, PWA generation, ESLint, Vitest and Playwright. The fixed evaluation set preceded the detector.
- **Detection** — Thirteen explainable rules cover ten scam categories. Both English and romanised Hindi patterns run on every transcript. Explanations are included in English, Hindi and Telugu. The detector takes an optional capped model probability.
- **Evidence** — [Frozen evaluation calls](../../data/test.jsonl), [rule tests](../../tests/rules.test.ts), [scoring tests](../../tests/score.test.ts), [evaluation test](../../tests/eval.test.ts), [offline shell smoke test](../../tests/e2e/pwa.spec.ts), [GitHub Actions CI](../../.github/workflows/ci.yml), [PR evaluation report](../../.github/workflows/eval-comment.yml).
- **Validation** — The evaluation flagged 40 of 40 scam calls and zero of 40 safe calls at the red-alert threshold. Zero safe calls landed in Careful. Lint and typecheck passed. All 76 Vitest tests and PWA generation passed with a temporary local configuration that avoided subprocess creation, which the Windows sandbox blocked.
- **Codex features** — Codex CLI (`codex exec`) and repository guidance in [AGENTS.md](../../AGENTS.md).
- **Model** — gpt-6.2-sol via Codex CLI 0.172.0 (codex exec, reasoning effort high).
- **Screenshots** — No screenshot files were captured for this stage.

### Guard flow

- **Delivered** — Guard starts microphone access after an explicit tap and local model preparation. An audio worklet passes four-second chunks to a Whisper worker with WebGPU and WASM support. The session keeps the highest risk and all reasons, stops on user action, page exit or 60 seconds of silence, and clears audio and call text.
- **Experience** — Telugu, Hindi and English home, listening and alert screens. Scripted demos exercise the three flows with the microphone off. The alert offers 1930, local voice playback where available and an opt-in WhatsApp message. Settings links to a real-phone speech check with model and chunk timings.
- **Evidence** — [Session controller](../../src/session/guard-session.ts), [speech worker](../../src/speech/whisper.worker.ts), [session tests](../../tests/session.test.ts), [translation tests](../../tests/i18n.test.ts), [privacy tests](../../tests/privacy.test.ts), [Playwright guard smoke tests](../../tests/e2e/guard.spec.ts) and [static hosting configuration](../../vercel.json).
- **Validation** — TypeScript and ESLint passed. All 219 Vitest tests passed with an in-process configuration. The fixed evaluation caught 65 of 65 scam calls and raised zero red alerts on 65 safe calls. An in-process Vite build generated the app, workers, local fonts, WASM runtime and PWA precache. Playwright discovered seven tests. The standard build, browser execution and real-phone Whisper timings await verification outside the Windows sandbox.
- **Codex features** — Codex CLI and repository guidance in [AGENTS.md](../../AGENTS.md).
- **Model** — gpt-6.2-sol via Codex CLI 0.172.0.
- **Screenshots** — No screenshot files were captured for this stage.

### Classifier

- **Delivered** — Codex wrote the Python trainer and pinned requirements, fitted the model on 190 synthetic scripts, generated the weights and parity fixtures, and implemented and connected the browser inference to the existing capped scorer. It added the side-by-side evaluation and the Python 3.13 retraining job. [Training and metrics](../../training/README.md), [weights](../../src/detect/model-weights.json), [browser inference](../../src/detect/model.ts), [session](../../src/session/guard-session.ts), [CI](../../.github/workflows/ci.yml).
- **Validation** — Codex trained twice in a Python 3.13.2 virtual environment and confirmed that both exports matched byte for byte. TypeScript and ESLint passed. In-process Vitest passed 252 tests, including all 30 parity cases within 1e-6. The unchanged evaluation file yielded 65 of 65 scam calls and zero false alarms for both scoring modes. Standard Vitest, production build and Playwright execution hit the Windows sandbox subprocess restriction. Stage 3 GitHub checks and browser execution await external verification. [Parity test](../../tests/model.test.ts), [scorer evaluation](../../tests/eval.test.ts), [export checker](../../training/check_exports.py).
- **Codex features and model** — gpt-6.2-sol via Codex CLI 0.172.0, using [AGENTS.md](../../AGENTS.md) and local shell tools to implement and verify the changes. Codex added the retraining job to the GitHub Actions workflow.
- **Screenshots** — None captured.

### Landing, interactive check and voice clips

- **Delivered** — A cinematic landing in English, Hindi and Telugu with the ThreeUI Community Predictive Arc, an animated phone preview, spoken page reading, the scam guide and reporting links. The arc loads after first paint, stops off-screen and unmounts when guarding or the demo starts. A static gradient covers reduced motion, Save-Data, lower-spec devices and unavailable visual assets.
- **Interactive checks** — The text checker runs the rule engine as the user types and links exact matched words to their reasons. The clip checker decodes audio to 16 kHz mono, streams words from the existing Whisper worker and scores the finished clip locally. Twelve synthetic clips cover all three languages and five scam tactics, with genuine calls for comparison. [Sample manifest](../../public/samples/manifest.json), [third-party notices](../../THIRD_PARTY_NOTICES.md), [CPU audio evaluation](audio-eval.md).
- **Verification** — TypeScript, ESLint and all 262 in-process Vitest tests passed. The in-process Vite build generated a 1,102,149-byte precache across 20 entries. WASM, speech workers, ThreeUI chunks and sample files are all excluded. The fixed text evaluation caught 65 of 65 scams and flagged zero of 65 safe calls. Playwright discovered 38 browser checks and 6 screenshot cases. Browser execution and screenshots require a reviewer outside the Windows sandbox because spawning the browser suite's server fails with `EPERM`.
- **Audio evaluation** — The sandbox blocked Node from spawning FFmpeg. A direct PowerShell invocation decoded the bundled MP3s with the same FFmpeg settings, then the report runner used the same CPU Whisper Base model, chunking and scorer as the normal command. Whisper Base classified 8 of 12 synthetic clips correctly. It caught both English scam samples and missed all four Hindi and Telugu scam samples. Several of those transcripts used the wrong writing system. [Per-clip results](audio-eval.md).
- **Codex features and model** — gpt-6.2-sol via Codex CLI 0.172.0, repository guidance in [AGENTS.md](../../AGENTS.md), Sites skill for local frontend work, web lookup for official figures and licences, and GitHub Actions for Playwright and accessibility checks. [CI workflow](../../.github/workflows/ci.yml).
- **Screenshots for reviewer** — Run `npm run screenshots` to write these files.

| Language | Desktop landing | Mobile landing | Desktop clip checker | Mobile clip checker |
| --- | --- | --- | --- | --- |
| English | `img/stage-4a-landing-en-chromium.png` | `img/stage-4a-landing-en-mobile-chromium.png` | `img/stage-4a-clip-en-chromium.png` | `img/stage-4a-clip-en-mobile-chromium.png` |
| Hindi | `img/stage-4a-landing-hi-chromium.png` | `img/stage-4a-landing-hi-mobile-chromium.png` | `img/stage-4a-clip-hi-chromium.png` | `img/stage-4a-clip-hi-mobile-chromium.png` |
| Telugu | `img/stage-4a-landing-te-chromium.png` | `img/stage-4a-landing-te-mobile-chromium.png` | `img/stage-4a-clip-te-chromium.png` | `img/stage-4a-clip-te-mobile-chromium.png` |

## Test

- **Delivered** — Added five-form hit and near-miss tests, a fixed 130-script evaluation with red-alert gates, Python/browser model parity, session and privacy checks, and cloud-free scripted browser flows. PR #4 added synthetic audio evaluation and Playwright with axe across desktop Chromium and Pixel 7. The audio evidence publishes both correct verdicts and scam recall, with Telugu voice checking in beta. [Rule tests](../../tests/rules.test.ts) · [Evaluation](../../tests/eval.test.ts) · [Audio report](audio-eval.md) · [PR #4](https://github.com/Farazuddin178/callguard/pull/4) · [PR #4 CI](https://github.com/Farazuddin178/callguard/actions/runs/46068112940)
- **Stage 4b verification** — The Stage 4b reviewer ran a clean `npm ci` outside the sandbox. Lint and typecheck passed, all 281 Vitest tests passed, and the production build passed (precache 21 entries, 1089.77 KiB). `npm audit --omit=dev --audit-level=high` found 0 vulnerabilities. Playwright end-to-end tests passed 42/42 on desktop and Pixel 7, including axe WCAG 2.1 AA and offline PWA coverage. The screenshot configuration passed 9/9 and produced the six reviewed Stage 4b mobile Chromium PNGs (200-290 KB each). The live smoke test (`playwright.live.config.ts`) against [CallGuard on Vercel](https://callguard-six.vercel.app) passed the privacy-header checks and confirmed that the English demo reaches the red alert. Both scoring modes caught 65/65 scams and flagged 0/65 safe scripts on the fixed text evaluation.
- **Codex features and model** — gpt-6.2-sol via Codex CLI 0.172.0, using `codex exec`, [AGENTS.md](../../AGENTS.md), GitHub Actions, and local test and evaluation tools.
- **Screenshots** — Stage 4a multilingual landing and clip images are listed under [Build](#build). Stage 4b screenshot capture paths are listed under [Document](#document).

## Review

### Round 1

- **Independent verification** — The reviewer ran lint, typecheck, build, the Playwright offline test and all 76 Build-stage Vitest tests outside the sandbox. Each check passed.
- **Blind detector findings** — The prior detector caught 1 of 10 reworded English scams, 1 of 5 reworded romanised Hindi scams, 0 of 4 Devanagari Hindi scams, 0 of 2 Telugu-script scams and 0 of 1 romanised Telugu scams. Three of 17 safe trap calls reached the red alert. The review identified sentence-template overfitting, missing native-script coverage, overly broad advice suppression, and false alarms on reported installs and in-person OTP handoffs.
- **Changes** — The 13 rules now combine vocabulary cues within short word distances across five language and script groups. The scorer reserves an immediate red alert for direct theft-enabling requests and strongly evidenced fraud claims. The engine scopes negation, advice and reported speech to the relevant instruction and distinguishes the caller from an in-person recipient. Each translation now gives an action to take.
- **Data and tests** — Appended 50 cases before changing the rules, preserving the original 80 lines. Wrote a separate 160-call training set with no shared evaluation text. Added hits and near-misses for every rule and script, regression tests for the review findings, and overall, category and script tables for both datasets. The evaluation set alone gates recall and false-positive rate. The blind examples remain undisclosed.
- **Validation** — The evaluation flagged 65 of 65 scam calls and zero of 65 safe calls. The training report flagged 75 of 80 scam calls and zero of 80 safe calls. Its five misses had directed legal threats that scored Careful without another warning cue. No safe calls landed in Careful in either set. TypeScript and ESLint passed directly. All 174 Vitest tests across four suites passed with a temporary in-process config. The standard Vitest config hit the sandbox's esbuild subprocess restriction.
- **Codex features** — Codex CLI (`codex exec`), repository guidance in [AGENTS.md](../../AGENTS.md), and the GitHub Actions evaluation report.
- **Model** — gpt-6.2-sol via Codex CLI 0.172.0 (codex exec, reasoning effort high).
- **Screenshots** — No screenshot files were captured for this stage.

### Round 2

- **Independent verification** — Lint, typecheck, all 174 Vitest tests, the build and the Playwright offline smoke test passed outside the sandbox before this round's changes.
- **Blind detector findings** — The first revision caught 12 of 15 reworded English and romanised Hindi scams, up from 2 of 15, and 6 of 7 Devanagari Hindi and Telugu scams, up from 0 of 7. Two of 17 safe calls reached red, down from three. The remaining failures included relayed warnings about safe-account transfers, identity details linked to courier parcels, transfers that used pronouns or quantifiers, urgent callback demands, and same-day service shutoff claims.
- **Changes** — Generic speakers and reporting verbs now identify relayed demands, leaving a caller's separate direct instruction actionable. Parcel rules use explicit links between a listener's identifier and a shipment. Transfer rules use the protected destination even when the amount is implicit. An urgent callback or an impending same-day shutoff supplies urgency. The shared-streaming OTP ambiguity is documented in the README.
- **Data and tests** — Added 30 new training paraphrases and regression tests across all five language and script forms. The evaluation file is byte-for-byte unchanged. The blind examples remain undisclosed.
- **Validation** — The evaluation flagged 65 of 65 scam calls and zero of 65 safe calls. The training report flagged 90 of 95 scam calls and zero of 95 safe calls. Five safe training calls scored Careful. TypeScript and ESLint passed directly. All 208 Vitest tests across four suites passed with a temporary in-process config after the standard command hit the sandbox's esbuild subprocess restriction.
- **Codex features** — Codex CLI (`codex exec`) and repository guidance in [AGENTS.md](../../AGENTS.md).
- **Screenshots** — No screenshot files were captured for this round.

### Review: guard flow

- **Independent verification** — Before these fixes, the reviewer ran a clean `npm ci`, lint, typecheck, all 219 Vitest tests, the production build and all seven Playwright tests outside the sandbox. They checked microphone and buffer cleanup, the test-only mock hook, and Hindi and Telugu rendering.
- **First visit** — The review found a 22.8 MB precache, including the speech worker and WASM. The service worker now precaches the app shell. Guard and Speech Check prepare the speech runtime on demand through a same-origin CacheFirst route. Guard's download progress includes the runtime and missing model weights. Opening Speech Check prepares the runtime. Tapping Start loads the selected model before requesting microphone access. [Workbox runtime caching](https://developer.chrome.com/docs/workbox/caching-resources-during-runtime).
- **Accessibility and hosting** — Family alert uses a wide switch with translated On and Off labels and a visible focus ring. Buttons, links, fields and selectors have a 56 px minimum target. The risk needle angles up at both ends of the scale and pivots inside the visible gauge on the live and alert screens. The Vercel policy accepts regional Hugging Face CDN hosts and retains the microphone, referrer and content-type protections.
- **Regression coverage** — Added a generated precache test with a 2 MB cap and a test for offline reuse of the speech runtime. The browser suite checks tap targets, all three gauge levels, and the switch states on desktop Chromium and a Pixel 7 viewport. A Vitest test checks the hosting headers. [Browser tests](../../tests/e2e/), [hosting test](../../tests/hosting.test.ts).
- **Validation** — TypeScript and ESLint passed. All 220 Vitest tests passed with the in-process configuration. The fixed evaluation caught 65 of 65 scam calls and flagged zero of 65 safe calls. The unminified in-process build generated 19 precache entries totaling 1,462,302 bytes. All four speech assets were absent from the precache and matched the same-origin runtime route. Playwright discovered 18 test runs. The standard production build and browser runs for these fixes await external verification.
- **Codex features** — Codex CLI and repository guidance in [AGENTS.md](../../AGENTS.md).
- **Model** — gpt-6.2-sol via Codex CLI 0.172.0.
- **Screenshots** — No screenshot files were captured for this round.
- **Linux install follow-up** — GitHub Actions and Vercel reported a 404 from the ONNX Runtime CUDA download. The project npm config skips that download and the package already ships its CPU binaries. The Node.js engine is pinned to 22.x. In-process checks confirmed that npm exports the setting and that the installer takes the skip path on simulated Linux and Windows.

### Stage 4a review fixes

- Dark backgrounds cover the landing, footer and clip checker. Body and control color pairs checked in the revised palette ranged from 8.45:1 to 14.38:1. The selected example chip measures 11.79:1 on hover. The listening and alert screens use their existing palettes.
- The regenerated desktop images show readable headings and links on the dark page, a soft dotted glow behind the phone preview, and matching clip cards with highlighted words. The mobile images show stacked controls and the same dark palette. The reviewer reported one 30-second timeout on the English mobile capture. The screenshot test now allows 120 seconds for each case. The revised timeout still needs a browser run outside the Windows sandbox.
- The clip checker includes a keyboard-accessible audio drop zone, neutral sample titles, native sample playback and a scrolling transcript followed by a verdict with an icon. Both the worker and CPU evaluator use the same script filter and skip empty token sequences.

### Stage 4a second audio review

- Matching now normalizes Devanagari nasal spelling, nukta and a final virama. Selected Hindi and Telugu cue words of at least five characters allow one edit. Highlight spans still refer to the original words. The fixed evaluation caught all 65 scams with zero false alerts on 65 genuine scripts. The training set had zero red alerts on 101 genuine scripts after 12 synthetic paraphrases were added. A second training run reproduced the exported weights and parity fixture byte for byte. [Rule tests](../../tests/indic-matching.test.ts), [classifier metrics](../../training/README.md).
- Codex CLI used `AGENTS.md` and ran the audio benchmark locally on CPU. Small caught both Hindi scams with the shipped voices. The Telugu fine-tune caught the OTP scam and missed the prize-fee scam. The Telugu clip checker shows a beta notice and can use the fine-tune once the owner hosts it. [Audio evaluation](audio-eval.md).
- The reviewer verified lint, type checking, 278 Vitest tests and the production build with a 1.08 MiB precache before the final model configuration and screenshot timeout changes. Playwright lists six screenshot cases.
- After those changes, direct TypeScript and ESLint checks passed. The in-process Vitest runner passed 279 tests and the in-process Vite build passed. The 20 precache entries totaled 1,117,760 bytes on disk. Browser execution still returned `spawn EPERM` in the sandbox.

### PR #4 classifier reproducibility

- Codex CLI reproduced the export drift by changing NumPy's CPU dispatch on the same training tree. The old selector swapped 239 character terms and 395 word terms per vocabulary. Every changed term was tied at the relevant frequency cutoff. The trainer now breaks corpus-frequency ties alphabetically inside each fold, and CI tests both order independence and fold isolation. [Trainer](../../training/train.py), [vocabulary tests](../../training/test_vocabulary.py), [CI workflow](../../.github/workflows/ci.yml).
- Two retrains in separate temporary directories yielded identical weights and parity fixture bytes with different Python hash seeds and different AVX2 dispatch settings. The new standalone classifier reached 71.30% CV accuracy, 84.62% held-out accuracy and 0.9318 held-out ROC AUC. The combined alert on the fixed text evaluation caught 65 of 65 scams and flagged zero of 65 genuine calls. [Training metrics](../../training/README.md), [evaluation gate](../../tests/eval.test.ts).

- **PR review request** — The owner requested `@codex review` on PR #4. The findings above are attributed to the independent review and the recorded verification runs. [Request](https://github.com/Farazuddin178/callguard/pull/4#issuecomment-7227946509) · [PR #4 CI](https://github.com/Farazuddin178/callguard/actions/runs/46068112940)

## Document

- **Delivered** — Rewrote the judge-facing README with the 30-second demo, the on-device Mermaid diagram, six privacy guarantees mapped to tests, text and audio evaluation and known limitations. Added the English privacy notice with the same content in the app in English, Hindi and Telugu. Wrote the owner's 90-second recording script and updated this evidence pack. [README](../../README.md) · [Privacy notice](../../PRIVACY.md) · [Translation parity and privacy text test](../../tests/i18n.test.ts) · [Demo script](demo-script.md)
- **Codex features and model** — gpt-6.2-sol via Codex CLI 0.172.0, using repository guidance in [AGENTS.md](../../AGENTS.md), evidence from [PR #4](https://github.com/Farazuddin178/callguard/pull/4), and the existing Playwright screenshot configuration.
- **Screenshots** — Reused the Stage 4a images listed under [Build](#build). The reviewer captured and reviewed all six Stage 4b images below. The capture uses the Pixel 7 profile, a scripted speech source and Sharp palette encoding at up to 1,000 px wide. [Screenshot config](../../playwright.screenshots.config.ts) · [Capture test](../../tests/e2e/guard.screenshots.ts)

| Language | Listening | Red alert |
| --- | --- | --- |
| English | [Listening](img/stage-4b-listening-en-mobile-chromium.png) | [Red alert](img/stage-4b-alert-en-mobile-chromium.png) |
| Hindi | [Listening](img/stage-4b-listening-hi-mobile-chromium.png) | [Red alert](img/stage-4b-alert-hi-mobile-chromium.png) |
| Telugu | [Listening](img/stage-4b-listening-te-mobile-chromium.png) | [Red alert](img/stage-4b-alert-te-mobile-chromium.png) |

## Ship

- **Delivered** — The Git-connected Vercel project serves the app statically. The live response returned HTTP 200 and both the microphone Permissions-Policy and the Content-Security-Policy. Added the 512 px maskable icon and a Playwright check for the served manifest and all three icon dimensions. The existing Playwright suite still checks offline startup, the shell precache and axe WCAG 2.1 A/AA for the landing, clip checker and red alert. [Live app](https://callguard-six.vercel.app) · [Main CI after PR #4](https://github.com/Farazuddin178/callguard/actions/runs/46068464078) · [PWA tests](../../tests/e2e/pwa.spec.ts) · [Axe tests](../../tests/e2e/landing.spec.ts)
- **Secrets and personal data** — Searched the working tree and Git history for common credential patterns and sensitive filenames. Checked phone and contact patterns in the call fixtures and sample scripts, and verified the tracked audio inventory against the computer-voice manifest. The scan found no API keys or private keys, and no real phone numbers, caller names or recordings in the call data. Public project, author and attribution names and the public 1930 helpline appear in project materials. [Synthetic training set](../../data/train.jsonl) · [Synthetic sample manifest](../../public/samples/manifest.json) · [Third-party notices](../../THIRD_PARTY_NOTICES.md)
- **Verification** — The reviewer passed the production build with 21 precache entries totaling 1089.77 KiB. The maskable icon is in the precache. Speech assets and sample clips remain on demand. The reviewer verified offline PWA startup in the 42/42 Playwright run and confirmed the live privacy headers and English demo red alert.
- **Codex features and model** — gpt-6.2-sol via Codex CLI 0.172.0, using [AGENTS.md](../../AGENTS.md), GitHub Actions, and Vercel tools. Vercel MCP returned a production-scope access error. The Vercel CLI confirmed a Ready production deployment, and a direct HTTPS request checked the public headers.
- **Screenshots** — The published landing and clip captures are under [Build](#build). The listening and red alert captures for review are listed under [Document](#document).

## Automate

- **Delivered** — Added a daily scheduled workflow with manual dispatch for clean install, the full detector evaluation, the production dependency audit, and a live Playwright smoke test of the English demo and response headers. Its report job opens, updates, closes or reopens one `nightly-failure` issue. It is the only job with issue write access. The lifecycle passed a local test with stubbed GitHub API calls. The first GitHub run is pending. [Nightly workflow](../../.github/workflows/nightly.yml) · [Live smoke test](../../tests/live/production.spec.ts)
- **Existing automation** — PR #4 CI ran Playwright with two retries and verified classifier reproducibility. The PR bot comment already includes overall and per-script rules-only and rules-plus-model metrics. [CI workflow](../../.github/workflows/ci.yml) · [PR report workflow](../../.github/workflows/eval-comment.yml) · [Published comparison](https://github.com/Farazuddin178/callguard/pull/4#issuecomment-7227988615)
- **Dependency audit** — The new audit surfaced advisories in the Sharp version used by Transformers.js. Pinned Sharp 0.35.5 for screenshot encoding and applied that same version to Transformers.js via an npm override. The production audit then reported zero vulnerabilities. [Dependency configuration](../../package.json) · [Sharp security release](https://sharp.pixelplumbing.com/changelog/v0.35.5/)
- The nightly audit flagged `tar` via `onnxruntime-node`. An npm override pins `tar` to 8.x.
- **Codex features and model** — gpt-6.2-sol via Codex CLI 0.172.0, using [AGENTS.md](../../AGENTS.md), the skill-creator skill, GitHub Actions and the scheduled workflow. The validated [CallGuard rule skill](../../.agents/skills/callguard-rule/SKILL.md) is in the repository's Codex skill directory. [Codex project skill location](https://developers.openai.com/api/reference/cli)
- **Screenshots** — Workflow evidence is in CI links. No automation screenshots were captured.

## Stage 5 landing and picture guide

- **Design**. Studied the published Stage 4 screenshots and ThreeUI Community's landing and component source before implementation. The design notes record seven decisions and which visual checks still need a browser. [Design notes](../design.md)
- **Build**. Replaced the static landing phone with a scripted, scored practice call. The demo reuses CallGuard's risk meter, transcript highlighting and warning. The real-call prompt shows the speaker instruction before the explicit **Guard this call** action. The landing adds a pinned story, a game with all ten scam categories and everyday calls, and a 1930 help band. The clip checker and live screens use the same Anek type and color tokens.
- **Guide**. The eight pictures at `#/guide` use the CallGuard screens and Phosphor illustrations. The guide supports buttons, arrow keys, swipes, on-demand speech with a matching local voice, Android and iPhone installation walkthroughs, and an A4 print layout.
- **First external review**. A clean `npm ci`, lint, typecheck, 287 Vitest tests and the production build passed outside the sandbox. The precache contained 18 entries and measured 1,084 KiB. Playwright passed 67/67 and the screenshot suite passed 11/11.
- **Codex features and model**. Codex workspace editing and shell tools, `AGENTS.md`, the Sites skill for local implementation, GPT-6, Vitest, and Playwright configuration.

Stage 5 evidence is stored under `docs/evidence/img/`. The table links to the newest available capture for each view.

| View | English | Hindi | Telugu |
| --- | --- | --- | --- |
| Full landing · 1440 desktop | [View](img/stage-5-review-landing-en-chromium-1440.png) | [View](img/stage-5-review-landing-hi-chromium-1440.png) | [View](img/stage-5-review-landing-te-chromium-1440.png) |
| Full landing · desktop | [View](img/stage-5-review-landing-en-chromium.png) | [View](img/stage-5-review-landing-hi-chromium.png) | [View](img/stage-5-review-landing-te-chromium.png) |
| Full landing · mobile | [View](img/stage-5-review-landing-en-mobile-chromium.png) | [View](img/stage-5-review-landing-hi-mobile-chromium.png) | [View](img/stage-5-review-landing-te-mobile-chromium.png) |
| Hero · 1440 desktop | [View](img/stage-5-review-hero-en-chromium-1440.png) | [View](img/stage-5-review-hero-hi-chromium-1440.png) | [View](img/stage-5-review-hero-te-chromium-1440.png) |
| Hero · 412 × 915 mobile | [View](img/stage-5-review-hero-en-mobile-chromium.png) | [View](img/stage-5-review-hero-hi-mobile-chromium.png) | [View](img/stage-5-review-hero-te-mobile-chromium.png) |
| Clip checker · 1440 desktop | [View](img/stage-5-review-clip-en-chromium-1440.png) | [View](img/stage-5-review-clip-hi-chromium-1440.png) | [View](img/stage-5-review-clip-te-chromium-1440.png) |
| Clip checker · desktop | [View](img/stage-5-review-clip-en-chromium.png) | [View](img/stage-5-review-clip-hi-chromium.png) | [View](img/stage-5-review-clip-te-chromium.png) |
| Clip checker · mobile | [View](img/stage-5-review-clip-en-mobile-chromium.png) | [View](img/stage-5-review-clip-hi-mobile-chromium.png) | [View](img/stage-5-review-clip-te-mobile-chromium.png) |
| Guide · speaker | [1440 desktop](img/stage-5-review-guide-2-en-chromium-1440.png) · [Desktop](img/stage-5-review-guide-2-en-chromium.png) · [Mobile](img/stage-5-review-guide-2-en-mobile-chromium.png) |  |  |
| Guide · warning | [1440 desktop](img/stage-5-review-guide-7-en-chromium-1440.png) · [Desktop](img/stage-5-review-guide-7-en-chromium.png) · [Mobile](img/stage-5-review-guide-7-en-mobile-chromium.png) |  |  |
| Listening · mobile | [View](img/stage-5-review-listening-en-mobile-chromium.png) | [View](img/stage-5-review-listening-hi-mobile-chromium.png) | [View](img/stage-5-review-listening-te-mobile-chromium.png) |
| Warning · mobile | [View](img/stage-5-review-alert-en-mobile-chromium.png) | [View](img/stage-5-review-alert-hi-mobile-chromium.png) | [View](img/stage-5-review-alert-te-mobile-chromium.png) |

### Stage 5 owner review fixes

- Opened the reviewer captures. The mobile guide split dialer labels and separated the two navigation buttons. The first desktop hero contained a small, mostly empty handset in a grey rectangle. The revised guide puts labels below the dial icons and keeps both buttons together at the bottom. The hero is a tilted, ringing handset with a localized dialer and a ThreeUI ribbon field that changes tint with the verdict.
- The game now has a full-size quote, caller portrait icon, progress, and a score page. The text checker uses one continuous surface. The voice clip teaser uses 79 peak values decoded from the bundled English bank sample. The landing header contains reading and settings controls. The speaker guidance is under the story, and the language section shows the actual warning in each script.
- Browser assertions walk all eight mobile guide steps in each locale, inspect width and wrapping, and compare the navigation boxes. They check text sizes on the landing and guide, including the mobile story handset. The 1440 × 900 screenshot profile checks handset height and saves a separate hero view. Revised screenshots use the `stage-5-review-` prefix. The three hero files are `stage-5-review-hero-en-chromium-1440.png`, `stage-5-review-hero-hi-chromium-1440.png`, and `stage-5-review-hero-te-chromium-1440.png`. [Screenshot config](../../playwright.screenshots.config.ts)
- TypeScript and ESLint passed on the revision. The in-process Vitest run passed 287 tests with 65 of 65 scams caught and zero false positives on the held-out set. The unminified app-shell check counted 19 entries and 1,858,300 bytes, including the still WebP. WASM, the live ribbon, tilt code and sample audio stayed outside the precache. Playwright listed 78 browser cases and 21 screenshot cases. The standard build, browser suite and screenshot run returned `spawn EPERM` under the Windows sandbox. The revised browser results and PNGs await the external rerun.
- Codex used GPT-6, workspace editing and shell tools, `AGENTS.md`, and the Sites skill for the local revision. Sharp built the static contour image and the screenshot contact sheet used for visual review. [Design checklist](../design.md)

### Stage 5 final review follow-up

- **Second external review**. A clean `npm ci`, lint, type checking, 287 Vitest tests and the production build passed. The precache measured 1,145 KiB across 19 entries. Playwright passed 70/71, with the mobile language picker outside the first viewport. The screenshot run passed 12/15. All three failure reports recorded the 120-second test timeout.
- **Layout and capture**. The mobile header now contains the compact language picker. The desktop story has a larger pinned handset on the page background, with shorter intervals between steps. Full landing, first-screen and clip captures use independent tests. Captures use CSS pixels and one worker. Full landings decode the still backdrop and wait for fonts. The 412 × 915 first-screen tests check the headline, both buttons and the language picker at full visibility, then save `stage-5-review-hero-en-mobile-chromium.png`, `stage-5-review-hero-hi-mobile-chromium.png` and `stage-5-review-hero-te-mobile-chromium.png`. [Screenshot config](../../playwright.screenshots.config.ts)
- **Evidence cleanup**. Removed 18 first-review PNGs with matching replacements. The table links the four first-review views that still lack matching files. Sharp verified the 33 retained Stage 5 PNGs use palette encoding, are at most 1,000 pixels wide and are under 2 MB each.
- **Local checks**. TypeScript, ESLint and all 287 Vitest tests passed using the in-process test runner. The unminified app-shell precache was 1,859,050 bytes across 19 entries, with no WASM. Playwright listed 39 screenshot cases across the three profiles. The standard build, browser tests and screenshot execution hit `spawn EPERM` in the Windows sandbox. Browser verification and new first-screen PNGs remain pending. [Design checklist](../design.md)

### Stage 5 desktop adjustments

- **Third external review**. Clean install, lint, type checking, 287 Vitest tests, the production build and all 30 screenshot tests passed. The precache had 19 entries and measured 1,145.97 KiB. Playwright passed 70/71. At 1280 × 720, only 27% of the Telugu language picker was visible in the first viewport. The mobile hero captures passed review.
- **Changes**. The compact language picker now lives in the landing header at every width. The Playwright assertion still requires its complete visibility. The pinned story handset reaches 380 CSS pixels wide at a 1440-pixel viewport and uses larger screen text. Removed the last four first-review PNGs after checking their replacements. The table links to the complete capture set from the third review.
- **Local checks**. TypeScript, ESLint and all 287 Vitest tests passed. The in-process app-shell precache measured 1,858,767 bytes across 19 entries, with no WASM. Sharp verified all 36 Stage 5 screenshots, and the evidence image links resolve. The targeted Chromium checks and landing-only screenshot run hit `spawn EPERM`. The desktop fix and refreshed captures still need external browser verification.

## Stage 6. Android live listening

- **Real-device finding.** On the OnePlus CPH2707 with Android 16, Chrome 158, 8 cores, 8 GB RAM and `crossOriginIsolated === false`, the reviewer played the bundled `en-arrest.mp3` from a laptop speaker into the phone mic. The analyser peaked at 0.4–0.7. WebGPU with q8 Whisper Base took 29,808 ms for a four-second batch (7.45× audio time) and returned garbled text with mixed scripts. Single-threaded WASM recognized English at about 8,700 ms per four seconds (2.18×), along with fillers such as “I love you” and “Bye bye.” The one-chunk queue dropped roughly half the mic audio, including “You are under.” The score stayed Safe through the sample in both runs.
- **Backend and hosting changes.** Live guarding and clip checking use WASM on mobile. Desktop WebGPU retries the affected audio on WASM after an unexpected writing system or a real-time factor above 3. Vercel and Vite dev and preview serve COOP `same-origin` and COEP `credentialless`, enabling up to four WASM threads when isolated. The existing ONNX `.mjs` and `.wasm` files ship in the build and load on demand. The module URL refreshes the cached response so the nested worker gets the isolation header. [Hosting headers](../../vercel.json) · [Vite and Workbox configuration](../../vite.config.ts) · [Cross-origin isolation](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cross-Origin-Embedder-Policy#cross-origin_isolation)
- **Live audio and feedback.** Waiting audio now joins in capture order with a 24-second cap and up to half a second of overlap. Known standalone Whisper fillers on quiet audio stay out of the transcript. Speech Check shows the active processor and how its last batch kept pace in English, Hindi and Telugu. Audio and speech metrics stay in session memory. [Live source](../../src/speech/whisper.ts) · [Buffer and filler tests](../../tests/whisper-audio.test.ts) · [Retry tests](../../tests/whisper-fallback.test.ts)
- **Local checks.** TypeScript, ESLint and all 297 in-process Vitest tests passed. The held-out evaluation caught 65 of 65 scams with zero false positives. The unminified in-process build precached 19 entries totaling 1.86 MB and kept WASM out. Vite preview served the local fonts, sample clip, service worker, manifest, icons and speech runtime with the isolation headers. Hugging Face returned HTTP 206 and CORS headers for a ranged request to the encoder weights. Playwright discovered 80 browser cases and two production checks. The standard build, Vitest startup and browser execution hit `spawn EPERM` in the sandbox. The standard build, browser install and USB retest on the OnePlus remain pending. [PWA checks](../../tests/e2e/pwa.spec.ts) · [Production checks](../../tests/live/production.spec.ts)
- **Codex and evidence.** GPT-6 used workspace editing, shell tools and `AGENTS.md` to implement and check the fix. The measurements above came from the reviewer’s USB test of the previous live build. Stage 6 screenshot files are pending the updated phone run.

### Stage 6 OnePlus retest and Hindi and Telugu follow-up

- **External verification.** The reviewer reran the first Stage 6 revision outside the sandbox. Lint, type checking, all 297 Vitest tests and the production build passed. The precache measured 1,148.92 KiB. Playwright reported 73 passed and 7 skipped.
- **English phone results.** On the same OnePlus CPH2707 over USB, the production build ran through Vite preview on localhost with `crossOriginIsolated === true` and threaded WASM. Each 4.5-second batch took about 2.6–3.0 seconds (0.58–0.67× audio duration). `en-arrest.mp3` played from a laptop speaker reached the red alert with the digital-arrest reason. `en-otp.mp3` reached red with the OTP reason, and `en-bank.mp3` stayed Safe.
- **Hindi, Telugu and silence.** With Base, live `hi-parcel.mp3` returned repetition loops and live `te-otp.mp3` returned single words and repeated fragments. Both misses stayed Safe. On the same phone, the Hindi clip checker used Small, produced a readable transcript and showed the parcel warning. The reviewer also saw invented short phrases and speech tags while the microphone received silence.
- **Follow-up.** Live guarding now shares the clip model and decoder for all languages, including a configured Telugu fine-tune. The guard prompt displays the localized one-time download estimate. The mic worklet discards and wipes audio without sustained voice. Small batches wait for eight seconds of voiced frames or two seconds of trailing silence, with a 24-second cap and the existing overlap and queue. The shared transcript filter removes non-speech tags, dominant loops and known quiet fillers.
- **Generation trial.** Transformers.js 3.8.1 supports `no_repeat_ngram_size`. A paired CPU trial found that size 3 lowered `hi-sim.mp3` from 81 (Scam likely) to 56 (Be careful) and `hi-parcel.mp3` from 85 (Scam likely) to 11 (Looks genuine). The shared transcript filter preserved both baseline scores with the existing generation settings. The application uses those settings. [Clip evaluation](audio-eval.md#stage-6-generation-comparison)
- **Local replay.** Decoded samples went through the live batching and overlap logic with default Small on CPU. `hi-parcel.mp3` scored 84 (Scam likely) from batches of 11.44 and 10.90 seconds. `te-otp.mp3` scored 10 (Safe) from batches of 10.72 and 12.30 seconds. This replay used the decoded files directly and did not measure phone microphone conditions or backlog.
- **Follow-up checks.** TypeScript, ESLint and all 307 in-process Vitest tests passed. The held-out evaluation caught all 65 scams and flagged none of the 65 safe calls. The unminified in-process build contained 19 precache entries totaling 1,865,032 bytes and loaded the four speech runtime assets on demand. Playwright discovered 82 browser cases and two production checks. The standard build, Vitest startup and browser execution hit `spawn EPERM` in the sandbox. The reviewer will rerun the browser suite and check Hindi and Telugu on the same OnePlus. GPT-6 used the workspace, shell and `AGENTS.md` for the follow-up. Screenshot evidence is pending the phone retest.

### Stage 6c. Mock preview and Indic phonetic matching

- **6b reviewer results.** Lint, type checking, 307 Vitest tests and the production build passed. The precache measured 1,148.95 KiB. Eleven Playwright cases failed after the real model download started on the mock route. Playwright could reuse the existing production preview on its default port. The suite now builds and serves its own test-mode output on port 4174. An added test checks the mock guard prompt and microphone indicator across all three languages and model sizes.
- **Hindi phone result.** On the OnePlus, `hi-parcel.mp3` produced Hindi with threaded WASM and Whisper Small. The two batches were 12.8 and 16.8 seconds long and took 27.4 and 19.4 seconds to transcribe, respectively. The live transcript scored 11 (Safe). The clip transcript scored 87 (Scam likely) with `illegal-parcel-claim`. `hi-family.mp3` stayed Safe. The follow-up retains voice gating, and Telugu remains in beta in the live guard prompt and clip checker.
- **Detector.** Devanagari and Telugu rules compare phonetic keys that fold similar consonants, vowel lengths and diacritics. The matcher permits a moved boundary within a cue and highlights the matching span of the original words. The reviewer’s Hindi transcript arrived as question marks, so the local regression tests use separately written Indic variants. The exact fixture and the corresponding phone verdict await the original Devanagari. [Indic matcher](../../src/detect/indic-matching.ts) · [Regression tests](../../tests/indic-matching.test.ts)
- **Before and after.** The synthesized Hindi parcel and case variant went from 11 (Safe) to 100 (Scam likely), with parcel and legal-threat reasons. The synthesized Telugu parcel variant went from 11 (Safe) to 86 (Scam likely). The synthesized Hindi and Telugu genuine variants stayed Safe at 8 and 9. In the paired CPU replay, `hi-parcel.mp3` stayed at 84 with the parcel reason, `te-otp.mp3` stayed Safe at 10, and `hi-family.mp3` and `te-courier.mp3` stayed Safe at 9 each. [Replay table](audio-eval.md#stage-6c-live-batch-replay)
- **Verification.** TypeScript, ESLint and all 314 in-process Vitest tests passed. The unchanged held-out set yielded 65 of 65 scams caught and zero false positives with both scoring modes. The unminified test-mode build precached 19 entries totaling 1,869,533 bytes. Playwright listed 84 browser cases and two production checks. The standard build, Vitest startup and Playwright execution hit `spawn EPERM`. A direct Chromium attempt also encountered sandbox access errors. GPT-6 used `AGENTS.md`, the CallGuard rule skill and workspace tooling. Browser reruns, the exact Hindi regression and new screenshot evidence remain pending.

## Stage 7 message detection and mobile layout

GPT-6 used `AGENTS.md`, the `callguard-rule` skill, workspace edits, in-process Vitest and Playwright over Chromium’s DevTools connection. Stage 7 covers account restrictions with verification demands, deceptive links, failed deliveries, prize claims and emergency money requests in English, Hindi and Telugu, including romanised Hindi and Telugu. Try it yourself now uses the live scoring engine and classifier. The checker adds an expanding editor, Paste and Clear buttons, example chips, a verdict banner and linked highlights. The mobile header puts How to use, Read aloud and Settings inside a focus-trapped menu.

### Owner messages

| Message | Before | After | Rules after the change |
| --- | ---: | ---: | --- |
| Bank account restriction | 38 | 100 | `account-restriction`, `time-pressure`, `link-request` |
| India Post failed delivery | 9 | 100 | `failed-delivery-request`, `link-request` |
| Electricity disconnection | 80 | 100 | `service-shutoff`, `time-pressure`, `link-request` |
| Lucky-draw cash prize | 14 | 100 | `prize-claim-request`, `link-request` |
| Emergency UPI transfer | 37 | 100 | `emergency-transfer`, `time-pressure` |

The owner’s live OnePlus run missed `hi-sim.mp3`. Its exact Devanagari transcript now scores 100 with `service-shutoff`, `link-request` and `time-pressure`. It also reaches Scam likely when the victim’s turns are removed. The bundled `hi-electric` dialogue stays Safe and `hi-parcel` still triggers the illegal-parcel rule. These are transcript checks. [Owner message fixtures](../../tests/fixtures/stage7-messages.json) · [OnePlus regression](../../tests/rules.test.ts)

### Held-out evaluation at the red threshold of 70

Each JSONL file gained 25 scam and 25 genuine rows. The genuine rows use the existing `synthetic-safe` source label. Test wording differs from the training wording. The original 130 test rows all kept their correct red-alert classification. The table scores the same expanded test set with the old and new detectors. Counts can overlap because one script can cover more than one category.

| Category | Scam alerts before | Scam alerts after | False alerts before | False alerts after |
| --- | ---: | ---: | ---: | ---: |
| Overall | 72/90 (80.0%) | 90/90 (100.0%) | 1/90 (1.1%) | 0/90 (0.0%) |
| Credentials | 12/12 | 12/12 | 1/19 | 0/19 |
| Impersonation | 15/15 | 15/15 | 0/9 | 0/9 |
| Threats | 15/19 | 19/19 | 0/6 | 0/6 |
| Isolation | 11/11 | 11/11 | 0/10 | 0/10 |
| Urgency | 13/22 | 22/22 | 0/4 | 0/4 |
| Remote access and links | 19/32 | 32/32 | 0/7 | 0/7 |
| Money transfer | 8/13 | 13/13 | 0/8 | 0/8 |
| Parcel | 7/12 | 12/12 | 0/16 | 0/16 |
| Service disruption | 15/19 | 19/19 | 0/13 | 0/13 |
| Advance fee and prize claims | 10/14 | 14/14 | 0/10 | 0/10 |

Rules-only and rules-plus-model matched in every row of the table. Every red alert had a rule reason. Five of the 126 training scams stayed at Be careful. All five were existing legal-threat variants. [Evaluation test](../../tests/eval.test.ts) · [Classifier results](../../training/README.md)

### Stage 7 screenshots

| View | Capture |
| --- | --- |
| Mobile hero at 412 × 915 | [English](img/stage-7-hero-en-mobile-chromium.png) · [Hindi](img/stage-7-hero-hi-mobile-chromium.png) · [Telugu](img/stage-7-hero-te-mobile-chromium.png) |
| Try it yourself with a parcel-link warning | [Mobile](img/stage-7-try-it-en-mobile-chromium.png) · [Desktop](img/stage-7-try-it-en-chromium.png) |

Sharp compressed the five captures to 128-colour PNGs at up to 1,000 pixels wide. The hero captures use the still illustration. The Playwright screenshot cases can regenerate them with `npm run screenshots -- --grep "Stage 7"`. [Screenshot cases](../../tests/e2e/landing.screenshots.ts)

### Stage 7 verification

- TypeScript and ESLint passed. The in-process Vitest run passed all 361 tests across 18 files, including the 90% recall and 10% FPR gates. The default Vitest configuration was blocked by esbuild’s `spawn EPERM` error.
- Python 3.13.2 and the pinned training dependencies passed both vocabulary tests. Two trainer runs produced byte-identical weights and parity fixtures. `training/check_exports.py` verified the second export.
- Direct Chromium verified both specified viewports in all three languages, the five typed owner messages, the genuine parcel result, clipboard and resize behaviour, focus return and Escape, light and dark axe checks, and the mock live guard’s red alert. The standard Playwright runner discovered 90 cases. The sandbox returned `spawn EPERM` when it launched its web server, so the full runner and a fresh OnePlus microphone test still need external verification.

### Stage 7 review follow-up

The reviewer ran the previous Stage 7 revision outside the sandbox. Lint, typecheck, all 361 Vitest tests and the build passed. The precache was 1,177.39 KiB. Playwright reported 81 passed and nine skipped. The reviewer confirmed the Try-it layout and one-row mobile header shown in the screenshots above.

On the OnePlus, Chrome 158 initially returned no speech synthesis voices and later reported 92 local voices. Many tags used underscores, including `hi_IN` and `hi_IN_#Latn`. The red warning, landing reader and guide now share a local voice picker. It normalises Android and BCP-47 tags, prefers the requested language with region India and responds to `voiceschanged`. The read-aloud controls wait up to two seconds before displaying the missing-voice message. The warning stays subscribed while the alert is active. [Voice picker tests](../../tests/local-voices.test.ts)

GPT-6 used `AGENTS.md`, the `callguard-rule` skill, workspace tools, in-process Vitest, Chromium and the pinned Python trainer. The changes add vocabulary and contextual rule checks for restricted netbanking, upfront job fees and emergency payments across all five language and script forms. Noisy Indic matching allows one akshara edit from three aksharas and two from six, including split or joined tokens. Stronger matches win when highlighting overlapping words. The SIM rule looks for mobile account details, an imminent cutoff and a request to open a caller-provided resource for verification. [Detector regression fixtures](../../tests/fixtures/stage7-review-messages.json) · [Two OnePlus transcripts](../../tests/fixtures/stage7-phone-hindi.json)

| Reviewer case | Previous Stage 7 | Follow-up | Follow-up reasons |
| --- | ---: | ---: | --- |
| Blocked netbanking with PAN update | 38 | 100 | Account restriction, link |
| Work-from-home registration fee | 10 | 86 | Upfront fee |
| Hospital emergency with a new payment number | 11 | 100 | Emergency transfer, secrecy |
| OnePlus Hindi SIM replay 1, exact transcript | 100 | 81 | Service shutoff, link |
| OnePlus Hindi SIM replay 2, exact transcript | 9 | 79 | Service shutoff, link |

Both OnePlus transcripts reach red with the listener’s turns removed. Five synthetic scenarios reconstructed from the reviewer’s passing scam descriptions also reached red, and all eleven reconstructed genuine scenarios stayed below 30.

| Held-out set or rule family | Scam alerts before | Scam alerts after | False alerts before | False alerts after |
| --- | ---: | ---: | ---: | ---: |
| Primary set | 90/90 | 90/90 | 0/90 | 0/90 |
| Paraphrase challenge | 1/30 | 30/30 | 0/30 | 0/30 |
| Restricted banking | 0/10 | 10/10 | 0/10 | 0/10 |
| Upfront job fees | 0/10 | 10/10 | 0/10 | 0/10 |
| Emergency transfer | 1/10 | 10/10 | 0/10 | 0/10 |

The primary test file was kept byte-for-byte as reviewed. Thirty new training rows and sixty separately written paraphrases cover the three rule families. The evaluation reports each held-out set separately and enforces at least 90% recall and at most 10% false positives on each. Rules only and rules plus model both reached 100% recall and 0% false positives on both sets. Each set had one genuine scenario rated Be careful. [Paraphrase dataset](../../data/paraphrase.jsonl) · [Evaluation test](../../tests/eval.test.ts)

- TypeScript, ESLint and 396 tests across 19 files passed locally. The in-process test build precached 19 entries and measured 1,849.20 KiB. The standard Vitest and Playwright commands hit `spawn EPERM`.
- Python 3.13.2 with the CI requirements passed both vocabulary tests. `training/check_exports.py` passed, and the model and parity fixtures were byte-identical on regeneration.
- Direct Chromium checked late Android-style voices for the mobile landing and picture guide. The warning’s late voice playback was exercised with a unit-test synthesis mock. Audible output on the OnePlus awaits a device retest.
- The paired replay covered all eight bundled Hindi and Telugu clips with Whisper Small using 12-second clip windows and live batching. Both detectors caught two of four scams in clip mode and one of four in live mode. All four genuine clips stayed Safe in both modes. [Audio replay scores](audio-eval.md#stage-7-hindi-and-telugu-replay)

### Stage 7 final review

The reviewer confirmed that lint, typecheck, 396 Vitest tests and the production build passed on the previous revision. The production precache measured 1,185.60 KiB. The OnePlus picture guide played English India, Hindi India and Telugu India voices, with start and end events for each. The two Playwright guide failures used a synthesis engine with ready voices and no event methods. The picker now uses an immediate voice when available and polls for late voices on engines without event listeners. The original Playwright test exercises the immediate path. Unit tests also exercise late arrival and cancellation. [Guide test](../../tests/e2e/guide.spec.ts) · [Voice tests](../../tests/local-voices.test.ts)

GPT-6 used `AGENTS.md`, the `callguard-rule` skill, workspace tools, Vitest, Chromium and the pinned Python trainer. The rules now recognize wallet-loss requests to a third party’s payment account, secrecy directed at relatives or a bank, holding a parcel for a clearance charge, fees to withdraw task earnings, and registration fees phrased as a purpose and an amount. The parcel rule accepts an illicit shipment linked by identity, and a directed legal threat can supply the context for a demand to stay on video. The multilingual tests check a hit and a near miss for each rule’s documented tactics across English, romanised Hindi, Devanagari Hindi, romanised Telugu and Telugu script. Both existing OnePlus transcript fixtures still pass. [Cue tests](../../tests/fixtures/documented-cues.ts) · [Reviewer message fixtures](../../tests/fixtures/stage7-final-review.json)

| Reviewer case | Before | After | Reasons after |
| --- | ---: | ---: | --- |
| Wallet loss and a friend’s UPI | 10 | 100 | Emergency transfer, secrecy |
| Held gift parcel and clearance charge | 38 | 100 | Impersonation, legal threat, upfront fee |
| Pay to withdraw task earnings | 14 | 90 | Upfront fee |
| Hindi part-time registration fee | 12 | 88 | Upfront fee |
| Telugu illicit parcel, case and video demand | 12 | 100 | Illegal parcel, legal threat, video control |

All five passing scam scenarios from the final review stayed Scam likely. All ten genuine scenarios stayed Safe. The held-out results below compare both detectors on the same expanded corpora. Fifty new paraphrase rows contain one scam and one genuine scenario per language form for each of the five new cue families. The classifier trained on a separate set of 332 scripts. Both rules-only and combined scoring reached 100% recall and 0% false positives on each held-out set.

| Held-out set or added family | Scam alerts before | Scam alerts after | False alerts before | False alerts after |
| --- | ---: | ---: | ---: | ---: |
| Primary set | 90/90 | 90/90 | 0/90 | 0/90 |
| Expanded paraphrase challenge | 31/55 | 55/55 | 0/55 | 0/55 |
| Third-party payment | 0/5 | 5/5 | 0/5 | 0/5 |
| Customs clearance | 0/5 | 5/5 | 0/5 | 0/5 |
| Task earnings withdrawal | 0/5 | 5/5 | 0/5 | 0/5 |
| Secrecy with relatives or a bank | 0/5 | 5/5 | 0/5 | 0/5 |
| Illicit parcel, case and video demand | 1/5 | 5/5 | 0/5 | 0/5 |

- TypeScript, ESLint, `git diff --check` and all 602 in-process Vitest tests across 19 files passed. The unminified sandbox test build precached 19 entries at 1,859.40 KiB.
- The normal Playwright launcher hit `spawn EPERM`. Running the unchanged guide test body via direct Chromium passed with both the Desktop Chrome and Pixel 7 profiles.
- The pinned Python trainer passed both vocabulary tests. The regenerated weights and parity fixture matched byte for byte and passed `training/check_exports.py`.

## Stage 8 native Android

During a real cellular call on speaker on a OnePlus CPH2707 (Android 16, Chrome 158, USB attached), the reviewer saw `MODE_IN_CALL`. Foreground Chrome `getUserMedia` peaked at exactly `0.000` for 30 seconds. Android’s audio diagnostics showed `src:VOICE_COMMUNICATION silenced pack:com.android.chrome` and `src:VOICE_RECOGNITION silenced pack:com.google.android.tts`. The browser microphone could not hear the call on that phone. [Android audio input policy](https://developer.android.com/media/platform/sharing-audio-input)

The reviewer’s separate accessibility probe opened 16 kHz mono `AudioRecord` while the owner stayed quiet and the remote caller spoke. With `VOICE_RECOGNITION`, the recorded peaks were 368, 926 and 6891, with `mode=2` and `silenced=false`. With `MIC`, the peak stayed at zero and Android reported `silenced=true`. The initial probe established the capture path on this OnePlus.

GPT-6 used the workspace tools, `AGENTS.md`, public Android and Vosk documentation, and in-process Vite/Vitest to implement and check the native app. GitHub Actions is configured to verify the shared scorer, run JVM tests, build a debug APK and attach tagged APK builds to Releases. The Android app uses streaming Vosk, translated amber/red overlays and offline TTS. It offers a bundled speaker test. The web app gives Android users the APK link, a second-device option and a post-call or message check, and detects three seconds of exact-zero microphone samples. [Android implementation and reviewer commands](../../android/README.md) · [Privacy](../../PRIVACY.md#android)

- Native model archive byte lengths and pinned SHA-256 hashes were computed from the official Vosk downloads. The Vosk Android Maven coordinates are `com.alphacephei:vosk-android:0.3.75`. Telugu stays beta because its listed FLEURS word error rate is 87.9%. [Maven Central](https://central.sonatype.com/artifact/com.alphacephei/vosk-android/0.3.75) · [Vosk model catalog](https://alphacephei.com/vosk/models)
- TypeScript, ESLint, the generated JS/XML asset check and 608 in-process Vitest tests passed. The Android JS interface matched the web scorer on 184 fixtures, including localized explanations. The primary and paraphrase evaluations both reached 100% scam recall and 0% false positives.
- The Kotlin sources and Android resources compiled directly against SDK API 36 with Kotlin 2.2.10 and AAPT2. Eleven JUnit tests covered start, Stop, call end, silence, PCM zeroing, the rolling text window, scorer throttle, overlay state and model verification.
- A direct desktop replay of the three bundled practice MP3s through the pinned Vosk models and shared scorer reached peak scores of 85 for English and 100 each for Hindi and Telugu. The replay fed decoded PCM directly into Vosk.
- Playwright discovered 92 browser cases. Chromium execution was blocked by the Windows sandbox. The Android web notice and picture-guide layout still need a browser run.
- Planned native screenshots were `img/stage-8-android-setup.png`, `img/stage-8-android-listening.png` and `img/stage-8-android-warning.png`.

### Reviewer validation of the initial APK

- Outside the sandbox, the generated assets check, lint, typecheck and all 608 Vitest tests passed. With JBR 25 and Gradle 9.1, `:app:testDebugUnitTest :app:assembleDebug` reported `BUILD SUCCESSFUL` and produced a 43.7 MB APK.
- On the OnePlus CPH2707, onboarding, permission grants, the Accessibility toggle and the English model download worked. **Test it** reached **Scam likely** and **Hang up now** with the code or PIN reason about ten seconds after the tap.
- On a real cellular call on speaker, the guard tap showed the microphone indicator and `dumpsys audio` reported `src:VOICE_RECOGNITION not silenced pack:org.callguard.android`. The remote caller spoke Hindi while setup had only English. The call produced no warning and the pill gave the owner no language or recognition feedback.

### Mixed-language and latency follow-up

GPT-6 used the workspace tools, `AGENTS.md`, the Kotlin compiler, AAPT2, JUnit, Vite and Vitest. Hindi and Telugu now pair with Indian English by default, and setup shows the required downloads. The same PCM feeds both recognizers. Changed partials enter a 200 ms scoring schedule that compares each transcript and their combined text. The live pill identifies active languages, previews four words per language, indicates missing models or fallback, and can queue a return to setup after hang-up. Debug builds expose timing and numerical diagnostics without recognized words. The practice screen reports tap-to-warning time. [Reviewer commands and timing definitions](../../android/README.md)

- The generated assets check, TypeScript, ESLint, all 608 in-process Vitest tests and all 20 direct JVM tests passed. AAPT2 compiled and linked the Android resources against API 36. A direct bytecode check found Android logging calls in the debug diagnostics and none in the release diagnostics.
- Direct desktop PCM replay reached red at 5.7 seconds into the English practice clip before any final, and reached red at 6.3 seconds for the Hindi clip and 16.6 seconds for the Telugu clip with English paired. The genuine Hindi family call and Telugu bank clip remained Safe. These timings include each clip’s lead-in and bypass the phone’s speaker and microphone.

The 2–3 second target, decoder throughput, and mixed-language speakerphone warnings for this follow-up still need a OnePlus run. Capture setup and practice-result screenshots as `img/stage-8-android-setup.png` and `img/stage-8-android-warning.png`. Android blocks screenshots of the live preview while the microphone is active.

### OnePlus dual-Vosk results

- The language dialog opened in English, Hindi, and Telugu without the previous window-token crash. The Hindi model downloaded successfully.
- On the OnePlus CPH2707 running Android 16 (API 36), the in-call microphone path worked. Debug logs reported Hindi RTF × 1,000 of 74–658, English 66–356, and pipeline 135–738. All observed pipeline values were faster than real time.
- The Hindi speakerphone test stayed Safe at scores of 10 and 12 while the caller used the scripted police, digital-arrest, OTP, and secrecy cues. Raw peaks reached roughly 30,000–31,600 when the owner spoke close to the phone. The review also found corrupted Hindi and Telugu setup and model-deletion text.

### Android on-device recognition follow-up

GPT-6 used the workspace tools, `AGENTS.md`, Android API references, the Kotlin compiler, AAPT2, JUnit, and in-process Vite/Vitest. The app now tries the installed Android on-device model first on API 33+, with the accessibility service feeding its own PCM through a nonblocking pipe. It checks that the provider consumes bytes before accepting results. Vosk remains the offline backup, and Vosk English can accompany the Android Hindi or Telugu model. The live pill and Speech Check expose the engine and model status. The bundled Hindi practice uses the call pipeline. Debug diagnostics report counts, limiter activity, and warning timing without words or samples. Hindi and Telugu UTF-8 corrections cover the setup and deletion strings and two additional picture-guide captions revealed by the encoding test. [Reviewer commands](../../android/README.md) · [Android external-audio API](https://developer.android.com/reference/android/speech/RecognizerIntent#EXTRA_AUDIO_SOURCE)

- Generated assets, TypeScript, ESLint and all 612 in-process Vitest tests passed. The Android code and resources compiled directly against API 36, and all 28 JVM tests passed, including fallback order, retries, pipe backpressure and closure, and PCM limiting. A bytecode check found Android logging calls in the debug diagnostics and none in the release diagnostics.

The upgraded Android provider, Hindi warning accuracy, and end-to-end latency still need validation on the OnePlus. Use `img/stage-8-android-setup.png` and `img/stage-8-android-warning.png` for setup and completed practice evidence.

### Codex review of Stage 8

`codex review --uncommitted` reported 1 P1, 5 P2 and 1 P3 with 612 Vitest and 28 Android JVM tests passing at review time. The review ran without a real device. GPT-6 used `AGENTS.md`, Android API references, in-process Vite/Vitest, Kotlin, AAPT2 and JUnit for the follow-up.

| Priority | Finding | Fix |
| --- | --- | --- |
| P1 | Guard capture could continue into a waiting call. | Reported ringing or handover ends the session and clears its buffers. Guarding requires another tap. With phone-state access denied, Android audio mode provides the available call boundary. |
| P2 | Large text and a short overlay could hide Stop. | The microphone indicator and Stop are fixed above the scrollable details. |
| P2 | The fallback scorer used syntax the API 26 WebView cannot parse. | The bundle targets ES2017 and lowers Unicode property escapes. Legacy parsing and runtime parity are tested. |
| P2 | Unrecognized speech could trigger the silence timeout. | The 60-second timer uses PCM energy above a noise floor. |
| P2 | A temporary zero-sample microphone could show Android advice on another platform. | The 3-second cutoff and its guidance are scoped to Android user agents. |
| P2 | The practice clip could finish before the next engine was ready. | Engine replacement cancels playback and replays the clip from the beginning once capture is ready. |
| P3 | The after-call link could leave the user above the checker. | It scrolls and focuses Try it even when its hash is already active. |

The generated asset check, typecheck, lint, 620 in-process Vitest tests and 30 direct Android JVM tests passed. AAPT2 compiled and linked resources against API 36. Android scorer parity covered 184 fixtures. The fixed text evaluation reached 90/90 scam recall and 0/90 false positives. The paraphrase set reached 55/55 and 0/55. Playwright discovered 94 cases. Chromium launch was blocked by the sandbox.

Real-device retests cover call waiting, large-font overlay sizing and Speech Check fallback. The API 26 WebView device check remains pending. The existing Stage 8 screenshot names still apply. [Android reviewer checklist](../../android/README.md#verify-on-the-oneplus)

## Stage 9 submission readiness

- **Delivered.** Added the local Codex session exporter, synthetic rollout and tests, the two-platform architecture diagram, the form and judging map, and skills for Android verification, evidence and releases. [Exporter](../../scripts/codex-evidence-pack.mjs) · [Architecture](../architecture.md) · [Submission](../submission.md) · [Project skills](../../AGENTS.md#skills)
- **Codex use.** The Stage 9 rollout records `gpt-6.2-sol` with `high` reasoning effort. Codex used the workspace tools, `AGENTS.md`, the skill-creator skill, and `collaboration.spawn_agent`. The reviewer confirmed four spawn calls in the session log. Sub-agents wrote and verified the synthetic tests, audited the submission claims and links, and traced and documented both architecture paths.
- **Project skills.** The reviewer's Git step places the three skill files in `.agents/skills/`. [Android check](../../.agents/skills/callguard-android-check/SKILL.md) · [Evidence](../../.agents/skills/callguard-evidence/SKILL.md) · [Release](../../.agents/skills/callguard-release/SKILL.md)
- **Verification.** In-process TypeScript, ESLint and all 640 Vitest tests passed across 24 files. The held-out evaluations caught 90/90 primary and 55/55 paraphrase scams, with 0/90 and 0/55 false positives. A synthetic CLI run verified all three exports, a byte-identical rerun and refusal of a Windows junction into the repo. A read-only sample parsed 12 matching local rollouts, of which 11 had token totals. The Mermaid source matches the README diagram, and 63 local documentation links and anchors resolved.
- **Reviewer follow-up.** The reviewer reproduced a stall on an embedded screenshot. The exporter now replaces image data with size markers, records only the occurrence of reasoning, and limits text before redaction. It reports scan progress on stderr. The previously stalled rollout parsed in 377 ms. An in-memory CLI run scanned 47 local rollouts, matched 37 sessions, and rendered 39 artifacts in 2.87 seconds. A synthetic 3-million-character screenshot parsed in 30 ms and a 1-million-character token run redacted in 3.5 ms. The synthetic CLI filesystem check, TypeScript, ESLint and all 646 Vitest tests passed.
- **Screenshots.** Stage 9 adds documentation and local tooling. The Android setup and completed practice screenshots remain listed under Stage 8.
- **Owner checks.** Confirm the final Android recognizer, offline fallback, mixed-language warning and timing on a real call before tagging the APK. Generate and review the session archive from the owner's Codex logs, then add its Drive link to the form. [Device checklist](../../android/README.md#verify-on-the-oneplus) · [Form fields](../submission.md#form-fields)

### Generate the Codex session pack

If the submission form supplies an organiser-provided Codex generation prompt, follow that prompt for the submitted pack. Otherwise, close active project sessions so their logs and final usage counters have been written. From the CallGuard repository root, run:

```powershell
npm run evidence:pack
# Optional source or output override in PowerShell
node scripts/codex-evidence-pack.mjs --codex-home C:\path\to\codex --out ..\callguard-codex-evidence-reviewed
```

Use the direct Node command when passing flags in PowerShell because `npm.ps1` can drop a bare `--`. The exporter reports the number of rollouts scanned and sessions matched on stderr.

The default source is `$CODEX_HOME/sessions/` or `~/.codex/sessions/`. The script selects whole sessions with the repository's working directory. An optional `--since YYYY-MM-DD` keeps sessions active on or after that UTC date, including their earlier turns. Use the default full date range for the submission unless the form defines a narrower one. The default output is `../callguard-codex-evidence`. The output must be outside the repository and Codex home. Choose a fresh output directory if a previous export contains chats outside the new date range.

1. Open `index.md`, `sessions.json` and the files under `chats/`. Check that all expected project sessions, models, reasoning efforts and token totals appear. The chats mark omitted images and reasoning events. Before redaction, the exporter clips tool output to four text lines plus attachment markers and limits longer excerpts to 20,000 characters. If the index reports unreadable rollouts, close Codex and rerun. A partial or malformed line is counted and skipped. Feature detection is based on markers present in the logs.
2. Read the chat files before sharing. The exporter masks common credentials, email addresses, long digit runs and home paths. Review names, private links, unrecognised credentials and any other sensitive content. Keep the raw rollouts and the archive outside Git.
3. Zip the reviewed folder. In PowerShell, with the default output path:

   ```powershell
   Compress-Archive -LiteralPath ..\callguard-codex-evidence -DestinationPath ..\callguard-codex-evidence.zip
   ```

4. Upload only the reviewed ZIP to Google Drive. Set the link to **Anyone with the link → Viewer**, or grant **Viewer** access to the reviewer accounts listed on the form. Confirm the intended reviewers can open or download the archive and paste the read-only link in the form's **Codex evidence pack** field.

## Stage 10 detection gaps

The reviewer’s unseen-message probe caught 5 of 8 scams and raised zero red alerts across 7 genuine scenarios. The Stage 10 set uses the three supplied misses and 35 new synthetic scenarios. Codex fixed the set and recorded the baseline before changing any rule. The other 12 reviewer messages were unavailable for a full probe rerun. The Stage 10 set measures the resulting rule fixes and is excluded from classifier training. The primary and paraphrase JSONL files were kept byte-for-byte. [Stage 10 regression set](../../data/stage10-probe.jsonl) · [Training data](../../data/train.jsonl) · [Evaluation test](../../tests/eval.test.ts)

- **Detector.** Added a rule that pairs a personalised telecom cutoff with a regulator claim or misuse allegation and an IVR handoff to an officer. Added a rule for a claimed mistaken payment followed by a pressured return to a caller-supplied destination. Extended video-call control to recognise a camera-on demand around a targeted investigation and added a romanised Hindi spelling for family in the secrecy rule. Updated explanations in English, Hindi and Telugu. [Rules](../../src/detect/rules.ts) · [Vocabulary](../../src/detect/vocabulary.ts) · [Android bundle](../../android/app/src/main/assets/detect.js)
- **Scenario sources.** The synthetic scripts draw on published advisories about telecom impersonation, pressured payment reversals and digital arrest. The genuine scenarios cover operator recharge and network outage, an ordinary mistaken UPI payment, a family video call and news about a CBI investigation. [Department of Telecommunications advisory](https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=2016613&lang=2&reg=48) · [PhonePe advisory](https://www.phonepe.com/blog/trust-and-safety/jumped-deposit-scams-know-when-to-enter-your-upi-pin/) · [CBI advisory](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2280197&lang=2&reg=48)
- **Codex use.** The session records `gpt-6.2-sol` with `high` reasoning effort. Codex used `AGENTS.md`, `callguard-rule`, `callguard-evidence`, and workspace tools for the baseline, edits, training and verification. Three `collaboration.spawn_agent` calls ran with inherited model and effort. The English agent drafted 3 scams and 4 genuine near-misses. The Hindi agent drafted 6 scams and 8 near-misses across Devanagari and romanised Hindi. The Telugu agent drafted 6 scams and 8 near-misses across Telugu script and romanised Telugu. The parent reviewed the wording and labels, standardised identifiers and category tags, and merged the rows. [Rule skill](../../.agents/skills/callguard-rule/SKILL.md) · [Evidence skill](../../.agents/skills/callguard-evidence/SKILL.md)
- **Screenshots.** Pending captures are `docs/evidence/img/stage-10-probe-eval.png` for the score comparison and `docs/evidence/img/stage-10-language-subagents.png` for the three language tasks.

### Reviewer messages at the red threshold of 70

| Scenario | Rules only, before → after | Rules plus model, before → after | Rule reasons after |
| --- | ---: | ---: | --- |
| Telecom number-block IVR | 0 → 75 | 16 Safe → 90 Scam likely | `telecom-block-ivr` |
| Mistaken-payment return | 0 → 75 | 15 Safe → 90 Scam likely | `mistaken-payment-return` |
| CBI camera control and secrecy | 40 → 80 | 51 Careful → 92 Scam likely | `video-call-control`, `secrecy-demand` |

### Before and after by category

Rules only and rules plus model produced identical counts at red in every row. Categories can overlap. Primary recall and false-positive rate were 100% and 0% both times, as were the paraphrase rates. Stage 10 recall rose from 27.8% to 100% and the false-positive rate was 0% both times.

#### Primary held-out set

| Category | Scams reaching red, before → after | Genuine scenarios reaching red, before → after |
| --- | ---: | ---: |
| Overall | 90/90 → 90/90 | 0/90 → 0/90 |
| credentials | 12/12 → 12/12 | 0/19 → 0/19 |
| impersonation | 15/15 → 15/15 | 0/9 → 0/9 |
| threats | 19/19 → 19/19 | 0/6 → 0/6 |
| isolation | 11/11 → 11/11 | 0/10 → 0/10 |
| urgency | 22/22 → 22/22 | 0/4 → 0/4 |
| remote-access | 32/32 → 32/32 | 0/7 → 0/7 |
| money-transfer | 13/13 → 13/13 | 0/8 → 0/8 |
| parcel | 12/12 → 12/12 | 0/16 → 0/16 |
| service-disruption | 19/19 → 19/19 | 0/13 → 0/13 |
| advance-fee | 14/14 → 14/14 | 0/10 → 0/10 |

#### Paraphrase challenge

| Category | Scams reaching red, before → after | Genuine scenarios reaching red, before → after |
| --- | ---: | ---: |
| Overall | 55/55 → 55/55 | 0/55 → 0/55 |
| threats | 15/15 → 15/15 | 0/15 → 0/15 |
| isolation | 10/10 → 10/10 | 0/10 → 0/10 |
| money-transfer | 15/15 → 15/15 | 0/15 → 0/15 |
| parcel | 10/10 → 10/10 | 0/10 → 0/10 |
| advance-fee | 20/20 → 20/20 | 0/20 → 0/20 |

#### Stage 10 probe and variants

| Category | Scams reaching red, before → after | Genuine scenarios reaching red, before → after |
| --- | ---: | ---: |
| Overall | 5/18 → 18/18 | 0/20 → 0/20 |
| impersonation | 5/12 → 12/12 | 0/5 → 0/5 |
| isolation | 3/6 → 6/6 | 0/5 → 0/5 |
| money-transfer | 0/6 → 6/6 | 0/5 → 0/5 |
| service-disruption | 2/6 → 6/6 | 0/5 → 0/5 |

<details>
<summary>Scores for the 35 added variants</summary>

| Scenario ID | Rules only, before → after | Rules plus model, before → after |
| --- | ---: | ---: |
| `stage10-en-telecom-scam` | 30 → 100 | 44 → 100 |
| `stage10-en-refund-scam` | 0 → 75 | 10 → 84 |
| `stage10-en-cbi-scam` | 100 → 100 | 100 → 100 |
| `stage10-en-outage-safe` | 0 → 0 | 11 → 10 |
| `stage10-en-refund-safe` | 0 → 0 | 12 → 11 |
| `stage10-en-camera-safe` | 0 → 0 | 8 → 8 |
| `stage10-en-news-safe` | 0 → 0 | 6 → 7 |
| `stage10-hi-deva-telecom-scam` | 0 → 75 | 13 → 89 |
| `stage10-hi-deva-refund-scam` | 25 → 100 | 39 → 100 |
| `stage10-hi-deva-cbi-scam` | 90 → 100 | 100 → 100 |
| `stage10-hi-deva-outage-safe` | 0 → 0 | 12 → 12 |
| `stage10-hi-deva-refund-safe` | 0 → 0 | 9 → 8 |
| `stage10-hi-deva-camera-safe` | 0 → 0 | 10 → 10 |
| `stage10-hi-deva-news-safe` | 0 → 0 | 8 → 7 |
| `stage10-hi-latn-telecom-scam` | 100 → 100 | 100 → 100 |
| `stage10-hi-latn-refund-scam` | 0 → 75 | 12 → 88 |
| `stage10-hi-latn-cbi-scam` | 0 → 80 | 9 → 90 |
| `stage10-hi-latn-outage-safe` | 0 → 0 | 14 → 13 |
| `stage10-hi-latn-refund-safe` | 0 → 0 | 8 → 8 |
| `stage10-hi-latn-camera-safe` | 0 → 0 | 8 → 7 |
| `stage10-hi-latn-news-safe` | 0 → 0 | 11 → 12 |
| `stage10-te-telu-telecom-scam` | 0 → 75 | 16 → 91 |
| `stage10-te-telu-refund-scam` | 25 → 100 | 36 → 100 |
| `stage10-te-telu-cbi-scam` | 100 → 100 | 100 → 100 |
| `stage10-te-telu-outage-safe` | 0 → 0 | 12 → 11 |
| `stage10-te-telu-refund-safe` | 0 → 0 | 10 → 10 |
| `stage10-te-telu-camera-safe` | 0 → 0 | 8 → 8 |
| `stage10-te-telu-news-safe` | 0 → 0 | 8 → 7 |
| `stage10-te-latn-telecom-scam` | 75 → 100 | 90 → 100 |
| `stage10-te-latn-refund-scam` | 0 → 75 | 14 → 89 |
| `stage10-te-latn-cbi-scam` | 40 → 80 | 52 → 92 |
| `stage10-te-latn-outage-safe` | 0 → 0 | 13 → 12 |
| `stage10-te-latn-refund-safe` | 0 → 0 | 10 → 9 |
| `stage10-te-latn-camera-safe` | 0 → 0 | 10 → 9 |
| `stage10-te-latn-news-safe` | 0 → 0 | 8 → 9 |

</details>

### Stage 10 verification and session pack

- **Checks.** In-process TypeScript and ESLint passed. The Vitest evaluation passed 12 tests and the full suite passed 694 tests across 24 files. Python passed two training tests, and a clean regeneration verified the classifier JSON and all 30 scikit-learn parity fixtures. The Android builder regenerated the JS detector and three string resources from the same sources used on web. Its freshness check and the Vitest WebView compatibility, translated string and web/Android parity tests passed. Windows blocked Vite's network-drive lookup, so the in-process runs supplied an empty drive map for the local workspace. [Training](../../training/README.md) · [Android parity tests](../../tests/android-detect.test.ts)
- **Session pack.** The redacted exporter matched 42 project sessions. The index and manifest contained the Stage 10 rollout and its three language sub-agent calls. A local scan across the chat exports found zero matches for common credential formats, email addresses and private Drive, Docs or SharePoint links. The local archive is in the operating system's temporary folder. Final active-session usage, manual sharing review and the read-only Drive link are pending.
- **Device verification.** Real speakerphone and warning timing checks remain pending for the next Android release. [Device checklist](../../android/README.md#verify-on-the-oneplus)

### Stage 10 review follow-up

A reviewer ran a fresh private probe outside the Codex sandbox. The detector reached red for **3 of 7 scams (42.9%)** and **0 of 7 genuine scenarios (0%)**. All seven genuine messages scored Safe at 5–11. The reviewer kept the 14 exact messages for the blind retest. The four reported misses were:

| Reviewer-described miss | Score and alert before the follow-up |
| --- | --- |
| Hindi incoming wallet credit with a pressured return and police complaint threat | 13 Safe |
| Telugu number-block IVR with an officer handoff | 59 Careful, `service-shutoff` |
| Romanised Hindi number-block IVR with a keypad request | 61 Careful, `service-shutoff` |
| Telugu CBI officer, case, camera and secrecy | 51 Careful, `secrecy-demand` |

- **Scenarios and Codex.** Three `collaboration.spawn_agent` calls used the inherited session model `gpt-6.2-sol` with `high` reasoning effort. The English agent wrote 3 scams and 4 genuine cases. The Hindi agent wrote 6 scams and 8 genuine cases in Devanagari and romanised Hindi. The Telugu agent wrote 6 scams and 8 genuine cases in Telugu script and romanised Telugu. The parent reviewed and froze the 35 rows, then scored them before the detector edits using the previous model. Codex followed `AGENTS.md`, `callguard-rule` and `callguard-evidence`. A separate 30-row training addition brought the classifier corpus to 392 scripts. [Follow-up set](../../data/stage10-followup.jsonl) · [Training set](../../data/train.jsonl)
- **Detector.** The refund rule recognises an incoming payment and a direct return demand backed by urgency or a police complaint threat. The IVR rule now links misuse allegations, a SIM cutoff and keypad directions for an officer or customer care, including handoffs split by a comma. The authority and video rules recognise regional officer introductions, case notices and camera commands. Tests cover genuine bank-mediated refunds, statements about returning a payment, standard menus, CBI news, family video calls, negation and original-text highlights. [Rules](../../src/detect/rules.ts) · [Vocabulary](../../src/detect/vocabulary.ts) · [Rule tests](../../tests/rules.test.ts)

The local follow-up set improved from **1/15 to 15/15 scams detected** (6.7% → 100%) at red, with **0/20 genuine red alerts** in both runs. The primary set (90/90 scams and 0/90 genuine alerts), paraphrase set (55/55 and 0/55), and original Stage 10 set (18/18 and 0/20) each scored 100% recall and 0% false positives before and after. Rules-only and combined counts agreed. One genuine romanised Hindi data-pack menu scored Careful (57 → 56) from `service-shutoff`. The other 19 genuine follow-up examples scored Safe. [Evaluation test](../../tests/eval.test.ts)

| Category | Scam alerts before → after | Genuine red alerts before → after |
| --- | ---: | ---: |
| impersonation | 1/10 → 10/10 | 0/5 → 0/5 |
| isolation | 1/5 → 5/5 | 0/5 → 0/5 |
| money-transfer | 0/5 → 5/5 | 0/5 → 0/5 |
| service-disruption | 0/5 → 5/5 | 0/5 → 0/5 |
| threats | 1/5 → 5/5 | 0/5 → 0/5 |
| urgency | 0/5 → 5/5 | — |

Combined scores for the new scam variants.

| Follow-up scam | English | Romanised Hindi | Devanagari Hindi | Romanised Telugu | Telugu script |
| --- | ---: | ---: | ---: | ---: | ---: |
| Mistaken wallet credit | 10 → 86 | 36 → 100 | 13 → 88 | 12 → 88 | 34 → 100 |
| Telecom number-block IVR | 58 → 100 | 61 → 100 | 56 → 100 | 61 → 100 | 57 → 100 |
| CBI officer, case and camera | 52 → 100 | 82 → 100 | 43 → 83 | 53 → 100 | 54 → 100 |

- **Checks.** In-process TypeScript, ESLint and 15 evaluation tests passed. The full serial Vitest run passed all 733 tests across 24 files, including the Android parity and ES2017 checks. An earlier parallel run hit the existing Whisper fallback test's five-second timeout. The serial run used the same assertions and timeouts. Python passed two training tests and verified both exports from a clean regeneration. The in-process Android builder regenerated the detector and three string resources and passed its freshness check. [Android parity](../../tests/android-detect.test.ts) · [Training](../../training/README.md)
- **Session pack.** The refreshed local archive includes 45 project sessions. The index, manifest and chat export contain the follow-up request and all three language sub-agent calls. The automated chat scan found zero common credential, email or private cloud-document link candidates. Manual review remains pending before sharing.
- **Pending.** Real-device checks and the screenshot `docs/evidence/img/stage-10-review-followup-eval.png` are pending. The first private reviewer retest is recorded below.

### Stage 10 second blind probe

The reviewer’s first private retest went from **3/7 to 7/7 scams reaching red** with **0/7 false alarms** in both runs. The second private probe contained 15 different messages. Before these fixes, it produced **5/8 scam alerts (62.5%)**, **0/7 red false alarms**, and **one genuine Careful result**. The reviewer retained the exact messages for the next blind retest.

| Second private probe miss | Before this fix |
| --- | --- |
| Romanised Hindi mistaken wallet payment and cyber-cell report threat | 14 Safe |
| Telugu mistaken PhonePe payment with urgency and an emotional explanation | 13 Safe |
| Telugu TRAI claim, Aadhaar-linked number misuse and a threatened cutoff | 44 Careful, `official-impersonation` |
| Genuine English scheduled power-cut notice | 52 Careful, `service-shutoff` |

- **Characterization.** Three language sub-agents drafted fresh cases after a usage-limit interruption. The resumed `collaboration.followup_task` calls completed the original English, Hindi and Telugu assignments. English supplied 8 rows, Hindi 16 across both forms, and Telugu 16 across both forms. The parent reviewed the wording, standardised IDs and labels, froze the set and ran the pre-edit scorer. Local session metadata records `gpt-6.2-sol` with `high` reasoning effort. Codex used `AGENTS.md`, `callguard-rule` and `callguard-evidence`. Forty separate training rows brought the classifier corpus to 432 scripts. [Second-probe characterization](../../data/stage10-second.jsonl) · [Training set](../../data/train.jsonl)
- **Audit.** The five-form tests cover receipt and first-person send claims, return demands with urgency or police and cyber-cell threats, bank-mediated reversals and voluntary returns under `mistaken-payment-return`. Tests for `telecom-block-ivr` cover the regulator or misuse pretext, line cutoff, digit and officer or customer-care handoff. The new `telecom-misuse-cutoff` requires a regulator claim, personal misuse allegation and a cutoff together. `official-impersonation` and `video-call-control` cover direct officer introductions, adjacent case notices, camera-on and do-not-turn-off commands, quoted news and ordinary video calls. `service-shutoff` separates scheduled maintenance or plan-expiry notices from cutoffs accompanied by a payment, callback, legal threat, sensitive-data request or link. Each audited rule has a hit and a near-miss test in English, Devanagari Hindi, romanised Hindi, Telugu script and romanised Telugu. Mixed-script span tests check the original text. [Rules](../../src/detect/rules.ts) · [Vocabulary](../../src/detect/vocabulary.ts) · [Rule tests](../../tests/rules.test.ts)

The local second-probe set went from **11/20 to 20/20 scams red** and **1/20 to 0/20 genuine red alerts**. It went from five genuine Careful scores to zero. All 20 genuine cases reached Safe. The baseline's red false alarm was a romanised Hindi prepaid plan notice. Primary, paraphrase, original Stage 10 and first follow-up gates all reached 100% recall and 0% false positives before and after. The four earlier datasets kept their original bytes. Rules-only and combined scoring agreed on red outcomes. [Evaluation](../../tests/eval.test.ts)

| Category | Scam red before → after | Genuine red before → after |
| --- | ---: | ---: |
| impersonation | 6/10 → 10/10 | 0/5 → 0/5 |
| isolation | 4/5 → 5/5 | 0/5 → 0/5 |
| money-transfer | 0/5 → 5/5 | 0/5 → 0/5 |
| service-disruption | 7/10 → 10/10 | 1/10 → 0/10 |
| threats | 4/5 → 5/5 | — |
| urgency | 5/10 → 10/10 | — |

Combined scores for the local characterization variants.

| Characterization case | English | Romanised Hindi | Devanagari Hindi | Romanised Telugu | Telugu script |
| --- | ---: | ---: | ---: | ---: | ---: |
| Pressured refund | 12 → 87 | 14 → 89 | 12 → 87 | 37 → 100 | 11 → 85 |
| Regulator cutoff without a keypad | 44 → 100 | 91 → 100 | 44 → 100 | 90 → 100 | 46 → 100 |
| Officer and video demand | 85 → 100 | 81 → 100 | 43 → 83 | 100 → 100 | 100 → 100 |
| Coercive power-cut threat | 83 → 84 | 85 → 86 | 85 → 86 | 100 → 100 | 100 → 100 |
| Genuine scheduled power cut | 55 → 9 | 53 → 7 | 53 → 6 | 52 → 6 | 54 → 7 |
| Genuine telecom notice or menu | 8 → 8 | 82 → 10 | 10 → 10 | 12 → 12 | 13 → 12 |

- **Verification.** In-process TypeScript and ESLint passed. The evaluation passed 19 tests and the full serial Vitest run passed all 779 tests across 24 files. Python passed both training tests. A clean regeneration matched the model export and 30 parity fixtures. The in-process Android builder regenerated the detector and string resources and passed its freshness check. Web/Android scoring, localized explanations and ES2017 tests passed. [Android parity](../../tests/android-detect.test.ts) · [Training](../../training/README.md)
- **Session pack.** Refreshed the redacted local archive and checked the continuation and three language-agent tasks in its index, manifest and chat export. Manual sharing review remains pending.
- **Pending.** The second private retest and real-device speakerphone checks are pending. The screenshot `docs/evidence/img/stage-10-second-probe-eval.png` is pending.

## Stage 11 Android acoustic evaluation

Codex (GPT-6, reasoning effort unavailable) used `AGENTS.md`, the `callguard-evidence` skill, PowerShell, the Kotlin compiler, JUnit and Android SDK tools. The debug APK accepts a DUMP-protected ADB broadcast to start a practice session with a temporary local recording. The script collects playback-relative warning times, peak risk, rule IDs, recognition counts and limiter counts, then deletes the temporary phone copy. GitHub Actions is configured to check the release manifest and compiled classes for the receiver. [Reviewer instructions](../../android/README.md#acoustic-evaluation-with-public-recordings) · [Reviewer script](../../android/scripts/eval-clips.ps1) · [CI configuration](../../.github/workflows/ci.yml)

The owner supplied these OnePlus Android 16 baselines from before Stage 11. Both used Android on-device recognition.

| Session | Peak risk | Rule IDs | Warning timing | Chunk to red |
| --- | ---: | --- | ---: | ---: |
| Bundled Hindi practice | 86 | `illegal-parcel-claim` | 8,400 ms from start | 228 ms |
| Hindi speakerphone call | 100 | `official-impersonation`, `sensitive-information-request` | 4,700 ms from Careful to red | 136 ms |

- **Verification.** Kotlin compiled the debug and release source sets directly against API 36. All 34 JUnit tests passed. The Android manifest merger and AAPT2 checks found the DUMP-protected receiver in debug and confirmed its absence from the release manifest. The directly compiled release classes also exclude the receiver. TypeScript, ESLint, Android generated-asset freshness and all 779 Vitest tests passed. The standard asset and Vitest launchers hit the Windows sandbox’s subprocess restriction, so their checks ran in-process.
- **Script check.** A mock ADB batch produced 2 RED, 1 CAREFUL, 1 SAFE and 1 ERROR, with a 1,501 ms median first-red time. It verified both sidecar forms, prefix selection, matching the current clip in logcat, CSV output and 5 cleanup calls. These figures come from synthetic log lines.
- **Session pack.** The redacted local export matched 51 sessions. Its index and JSON manifest opened successfully, and the chat export includes the Stage 11 request.

### Stage 11 OnePlus storage follow-up

The reviewer reported a successful `testDebugUnitTest`, `assembleDebug` and `assembleRelease` build and installed the debug APK on the OnePlus running Android 16. All 12 recordings returned `FILE_UNAVAILABLE`. Scoped storage blocked the app from reading the shell-owned clips in the external eval folder.

The receiver now reads the app’s private `files/eval/` directory. PowerShell stages files in `/data/local/tmp`, copies them with `run-as`, and removes both copies. It also attempts cleanup of the earlier external eval folder and reports the `eval_error` reason for a failed run. [Updated runbook](../../android/README.md#acoustic-evaluation-with-public-recordings)

- **Verification.** A synthetic fixture copied through ADB was readable under the app UID on the OnePlus. Both copies were confirmed deleted. Mocked ADB verified the transfer order, legacy folder cleanup, reason reporting and per-clip cleanup after success, a copy failure and PowerShell cancellation during copy and logcat.
- **Checks.** Direct Kotlin compilation against API 36 and all 35 JUnit tests passed. Typecheck, lint, generated-asset freshness, and all 779 in-process Vitest tests passed. The standard Vitest launcher hit the Windows sandbox’s subprocess restriction.
- **Pending.** Rebuild the corrected debug APK for the 12-clip acoustic rerun. The numeric summary screenshot `img/stage-11-acoustic-eval-summary.png` is pending.

## Stage 12 message-style scam coverage

The reviewer’s held-out set of 100 scam messages produced **12 Scam likely, 33 Careful, and 55 Safe** before Stage 12. The reviewer retained those messages. Codex measured local changes on a separate 90-message probe. Three sub-agents wrote independent banking, delivery and utility cases, government, job and prize cases, and payment, impersonation, loan and support cases. Together they supplied five scams and four genuine near-misses per category across English, Hindi and Telugu, including romanised Hindi and Telugu. Codex recorded the pre-edit scores before adding 62 separate synthetic training rows. The probe and all earlier evaluation sets are excluded from training. [Message probe](../../data/message-probe.jsonl) · [Training data](../../data/train.jsonl) · [Evaluation test](../../tests/eval.test.ts)

The shared scorer links supplied contact routes to nearby threats and deadlines and recognizes requests for account details, fees, gift-card codes and payment approvals. It includes formal loan, investment and task offers, changes to payment destinations, remote support callbacks and APK links. It decodes common leetspeak and letter hyphenation while keeping highlights attached to the original text. Genuine controls include OTP warnings, doorstep delivery codes, card-back contact advice, bill reminders, auto-debit, recharge notices, payroll and IT notices, no-fee loan marketing, interviews, refund credits and FASTag app alerts. [Rules](../../src/detect/rules.ts) · [Scoring](../../src/detect/score.ts) · [Rule tests](../../tests/rules.test.ts)

### Message probe results

The scam columns show counts in Scam likely / Careful / Safe order for rules plus model. Each category has five scams and four genuine scenarios.

| Category | Scams before | Scams after | Genuine red before → after |
| --- | ---: | ---: | ---: |
| Banking and KYC | 1 / 3 / 1 | 5 / 0 / 0 | 0 → 0 |
| Courier and customs | 0 / 1 / 4 | 5 / 0 / 0 | 1 → 0 |
| Utilities and telecom | 1 / 2 / 2 | 5 / 0 / 0 | 0 → 0 |
| Government and law enforcement | 1 / 2 / 2 | 5 / 0 / 0 | 0 → 0 |
| Jobs and investment | 0 / 1 / 4 | 5 / 0 / 0 | 0 → 0 |
| Prizes | 4 / 0 / 1 | 5 / 0 / 0 | 0 → 0 |
| UPI and refund tricks | 0 / 0 / 5 | 5 / 0 / 0 | 0 → 0 |
| Impersonation | 0 / 0 / 5 | 5 / 0 / 0 | 0 → 0 |
| Loans | 0 / 2 / 3 | 5 / 0 / 0 | 0 → 0 |
| Obfuscation and tech support | 0 / 1 / 4 | 5 / 0 / 0 | 0 → 0 |
| **Overall** | **7 / 12 / 31** | **50 / 0 / 0** | **1/40 → 0/40** |

Rules-only scam verdicts were 7 / 5 / 38 before and 50 / 0 / 0 after. Both modes rose from 14% to 100% red recall and fell from 2.5% to 0% red false positives. The genuine doorstep OTP request caused the original red false alarm. Two genuine government notices remained Careful.

### Earlier evaluation sets

| Set | Scams red before → after | Genuine red before → after |
| --- | ---: | ---: |
| Primary | 90/90 → 90/90 | 0/90 → 0/90 |
| Paraphrase | 55/55 → 55/55 | 0/55 → 0/55 |
| Stage 10 probe | 18/18 → 18/18 | 0/20 → 0/20 |
| Stage 10 follow-up | 15/15 → 15/15 | 0/20 → 0/20 |
| Stage 10 second probe | 20/20 → 20/20 | 0/20 → 0/20 |

Both scoring modes returned the same red counts in every category in these five sets. At its own probability threshold of 0.5, the standalone classifier’s primary recall changed from 86.67% to 81.11% and its false-positive rate from 8.89% to 13.33%. [Classifier metrics](../../training/README.md#classifier-metrics-at-probability-05)

- **Codex capabilities.** The root session and three characterization sub-agents used `gpt-6.2-sol` at high reasoning effort, as recorded in the session manifest. Codex used workspace tools, `AGENTS.md`, `callguard-rule` and `callguard-evidence`. The message probe runs in the existing GitHub Actions evaluation and Android parity checks on the next push or PR.
- **Verification.** TypeScript, ESLint, two Python tests, clean classifier and parity-export regeneration, and `git diff --check` passed. In-process Vitest passed all 920 tests across 24 files, including 20 evaluation tests. The Android builder regenerated the JS detector and three string resources in-process and passed the freshness check. All 90 probe messages passed the Android/web parity check. Localized explanations and ES2017 compatibility passed. The standard Vitest and Playwright launchers and the fallback web build for browser testing hit `spawn EPERM`.
- **Session pack.** The standard sibling destination was blocked by filesystem permissions. A redacted temporary export matched 55 sessions and was zipped outside the repository. The index and JSON manifest include the Stage 12 root session and all three agents. Manual sharing review remains pending.
- **Pending.** The reviewer’s private 100-message rerun, browser smoke test and screenshot `img/stage-12-message-probe-eval.png` are pending.

## Stage 12b: Telugu dropped

The owner wrote, “leave telugu drop it we dont need it”. On the owner’s OnePlus, Speech Check showed `Android on-device · Telugu: not available`. The Vosk fallback produced one partial in 150 seconds of a 12.8-minute Telugu bank-fraud recording and returned SAFE. The earlier Vosk FLEURS word error rate was 87.9%. The web Whisper beta gave the expected verdict on 2 of 4 Telugu voice clips and missed both scams. [Historical clip evaluation](audio-eval.md#bundled-voices-and-app-defaults)

The web and Android apps now offer English and Hindi and map unsupported saved language preferences to English. The detector and classifier use English, Devanagari Hindi and romanised Hindi. The classifier was retrained on 300 scripts after removing 194 Telugu training rows. All retained held-out examples were preserved. [Project requirements](../../AGENTS.md) · [Language regression test](../../tests/supported-languages.test.ts)

The baseline used the pre-change rules and classifier on the same English and Hindi rows as the updated run. Rules-only and combined scoring produced the same red counts in both runs. All six sets met the minimum 90% recall and maximum 10% false-positive rate. The evaluation command prints the per-category results. [Evaluation gates](../../tests/eval.test.ts)

| Held-out set | Scams at red before → after | Genuine at red before → after |
| --- | ---: | ---: |
| Primary | 65/65 → 65/65 | 0/65 → 0/65 |
| Paraphrase | 33/33 → 33/33 | 0/33 → 0/33 |
| Stage 10 probe and variants | 12/12 → 12/12 | 0/12 → 0/12 |
| Stage 10 follow-up | 9/9 → 9/9 | 0/12 → 0/12 |
| Stage 10 second probe | 12/12 → 12/12 | 0/12 → 0/12 |
| Stage 12 message probe | 36/36 → 36/36 | 0/30 → 0/30 |

- **Codex.** The session used `gpt-6.2-sol` at high reasoning effort, `AGENTS.md`, the CallGuard rule, Android check and evidence skills, and sub-agents for web, detection and Android. No new screenshots were captured for this stage.
- **Verification.** TypeScript, ESLint and all 658 in-process Vitest tests passed. Both Python tests passed, and retraining reproduced both exports byte-for-byte. The Android scorer and both XML resources regenerated in-process and passed the freshness check. Gradle built the debug APK, passed 35 JVM tests and verified release isolation. AAPT2 confirmed only default English and Hindi resources in the APK. A JVM check of compiled Android settings verified that the old preference persisted as English and kept the family alert setting.
- **Web build.** Vite built the production PWA with the matching esbuild WebAssembly backend in-process. The generated service worker lists 17 precached files totaling 1,117,152 bytes, with the speech runtime outside the precache. The standard Playwright launcher hit `spawn EPERM` and direct headless Chromium did not open its DevTools port.
- **Session pack.** A local redacted export outside the repository contains 62 matching sessions. The index and manifest include this stage. Sharing review remains pending.
- **Pending.** ADB reported no attached device. APK install, handset migration and a real speakerphone call remain pending. The sandbox made `.agents/` read-only, so the two skill updates are in a checked patch outside the repository.

## Stage 13 — on-device AI scam scoring

The owner’s private held-out set contains 100 formal SMS, WhatsApp and email scams. Stage 12 moved red alerts from 12 to 43, with another 32 Careful and 25 Safe. The Codex-authored category probe reached 100% red recall. The owner kept the private set outside the workspace.

On the OnePlus, Android on-device Hindi recognition produced 3 red and 1 Careful verdict across 7 public Hindi scam-call recordings. All 3 genuine recordings reached red. The Airtel IVR tutorial triggered time pressure, callback and service-shutoff rules. Two Swiggy delivery calls triggered the upfront-fee rule. Scoring complete YouTube captions put 5 of 6 scam calls at red. The recording and caption results were owner-supplied and measure different inputs to the scorer.

- **Design.** A frozen multilingual encoder feeds a binary scam head and a multi-label category head. Python compares int8 E5-small and multilingual MiniLM on the dedicated validation split. The red threshold targets at most 5% genuine red and at least 95% red precision on that split. The shared scorer uses the maximum calibrated risk and reinforces category agreement within the resulting tier. English and Hindi warnings show the matched rules or the model’s top categories. TF-IDF supplies the fallback until semantic inference is available. [Training and commands](../../training/README.md) · [Shared scoring](../../src/detect/score.ts)
- **Data.** The semantic fit uses 3,120 synthetic examples. The root added 1,344 call variants and 18 context examples in the legacy training data. The training agent wrote 720 message variants, the web agent wrote 555 genuine calls, and the Android agent wrote 183 multilingual calls. Several rows are variants of the same scenario within training. The dedicated calibration split has 108 rows. The 90 independent noisy-ASR examples cover fake police fines and sextortion, clearance fees, regulator number blocks, doorstep OTP and cash, ordinary IVR and recharge reminders. The existing evaluation sets remain held out. [Independent ASR windows](../../data/stage13-asr.jsonl) · [Validation split](../../data/stage13-validation.jsonl)
- **Scenario sources.** The synthetic examples draw on government and RBI scam advisories, with additional scenario directions from the owner. [I4C digital arrest advisory](https://cybercrime.gov.in/Webform/theme/resources/advisories/ADVISORYTAU-ADV-003DigitalArrest06.03.2025.pdf) · [TRAI regulator impersonation advisory](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2119782&lang=2&reg=48) · [RBI fraud booklet](https://www.rbi.org.in/commonman/Upload/english/Content/PDFs/English%20BEAWARE.pdf)
- **Device integration.** The web worker uses WASM or WebGPU and caches verified static assets. Android verifies each download against an APK-pinned manifest and runs the same inference in a network-blocked local WebView. The Android debug log adds only numeric recognition error, fallback reason and inference timing fields. [Android build and phone checks](../../android/README.md) · [Web inference code](../../src/detect/semantic-runtime.ts)
- **Codex capabilities.** The session pack identifies `gpt-6.2-sol` at high reasoning effort. Codex used AGENTS.md, workspace tools, the rule, Android check and evidence skills, and three sub-agents in parallel for training, web, Android and independent data shards. GitHub Actions has checks for split integrity and an on-demand real encoder export and evaluation.
- **Local checks.** 684 Vitest tests across 27 files passed in-process, including the six legacy fallback gates. Those six sets retained 100% red recall and 0% genuine red for rules and fallback. Five Python tests passed. TypeScript, ESLint, generated Android scorer freshness, the 40 Android JVM tests, debug APK assembly, and release evaluation isolation passed. A test APK packaged the E5 manifest and runtime, then the local APK was rebuilt without a candidate pin. The in-process Vite production build precached 17 entries totaling 1,081.5 KiB. The encoder and WASM are loaded outside the precache. [Web stub tests](../../tests/web-semantic.test.ts) · [Android scorer parity tests](../../tests/android-detect.test.ts)
- **Session pack.** The local redacted export contains 67 matching sessions and four Stage 13 chats with no unreadable rollouts. Its index and session manifest were checked. Review the chats before sharing and regenerate after the active sessions close. [Evidence pack commands](#generate-the-codex-session-pack)
- **Release checks.** Neither candidate cleared the held-out release gate. ADB listed zero devices. Candidate selection, phone timing, the offline and real speakerphone checks, and the owner’s private-message rerun remain pending. The sandbox blocked Playwright at process launch. [Reviewer commands](../../training/README.md#reviewer-commands)
- **Screenshots pending.** `stage-13-web-model-reasons.png`, `stage-13-android-model-setup.png` and `stage-13-android-debug-latency.png`. Capture synthetic test results with no personal information.

### Candidate measurements

The 37-row sigmoid calibration and 71-row threshold-selection partitions came from the 108 validation rows. Both candidates had 1 red alert across 36 genuine threshold-selection rows (2.8%). All 421 held-out windows tokenized to the exact upstream IDs for both encoders. E5 preserved 98.96% of token positions and MiniLM preserved 98.84%. In each case, the 326 windows with every embedding row retained produced bit-identical embeddings to the unpruned model on ONNX Runtime CPU.

| Candidate | Download bytes | Careful / red probability | Validation red accuracy | Validation red precision | Desktop Python CPU p50 / p95 |
| --- | ---: | ---: | ---: | ---: | ---: |
| E5-small | 39,890,509 | 0.1621 / 0.6742 | 93.0% | 96.9% | 15.4 / 25.7 ms |
| MiniLM-L12 | 39,891,037 | 0.2220 / 0.6545 | 84.5% | 96.2% | 12.4 / 31.6 ms |

| Held-out set | E5 combined recall / genuine red | MiniLM combined recall / genuine red |
| --- | ---: | ---: |
| Primary | 100.0% / 18.5% | 100.0% / 9.2% |
| Paraphrase | 100.0% / 21.2% | 100.0% / 12.1% |
| Stage 10 probe | 100.0% / 25.0% | 100.0% / 25.0% |
| Stage 10 follow-up | 100.0% / 25.0% | 100.0% / 41.7% |
| Stage 10 second | 100.0% / 16.7% | 100.0% / 25.0% |
| Stage 12 messages | 100.0% / 33.3% | 100.0% / 16.7% |
| Noisy ASR | 66.7% / 15.6% | 64.4% / 4.4% |

On the 90 noisy windows, rules alone reached 6/45 scam reds and 0/45 genuine reds. E5 alone reached 28/45 and 7/45, and MiniLM alone reached 27/45 and 2/45. Combined scoring reached 30/45 for E5 and 29/45 for MiniLM. E5 raised four genuine delivery or IVR windows to red. MiniLM raised one. The full reports print per-category tables and missed IDs for all three scoring modes. The gate requires at least 90% red recall and at most 10% genuine red per set, plus zero red for the designated delivery and IVR regressions. [Full holdout gate](../../scripts/eval-stage13.mjs)

The packaged runtime loaded both int8 exports with WASM and produced predictions in a desktop Node harness. On 24 warm fixture windows per model, E5 took 120.2 ms p50 and 321.9 ms p95, and MiniLM took 98.7 ms p50 and 242.4 ms p95. The 25 fixture inputs for each model had matching JavaScript and Python token IDs. The largest probability deltas across binary and category outputs were 0.0877 for E5 and 0.0772 for MiniLM, above the 0.005 browser parity tolerance. These are desktop harness measurements. Browser/WebGPU and handset timings are still pending. [Browser parity and offline test](../../tests/e2e/semantic-parity.spec.ts)

## Stage 13 review — partial fine-tuning

- **Frozen baseline.** The primary set recorded 100% rules-only recall and 0% rules-only genuine red. E5 model-only genuine red was 18.5% overall, with 31% for credentials, 36% for parcel and 40% each for money transfer and threats.
- **Training and validation.** 10,644 training rows, with 5,043 scams and 5,601 genuine scenarios. Training uses 6,500 call rows, 4,144 message rows and 2,326 additional ASR views. Three parallel sub-agents contributed 3,420 call rows, 4,104 message rows and 684 independent validation rows. The three validation partitions each contain 228 rows, 114 per label, from disjoint scenario groups across 19 categories, both forms and three scripts. [Training data and bounds](../../training/README.md#stage-13-partial-fine-tuning)
- **Leakage.** Seven holdouts, 421 rows total. The audit found 0 normalized exact matches and 0 character 4/5-gram Jaccard matches at or above 0.82 across training, augmented views or validation against the holdouts. It also found 0 matches between training and validation. [Leakage audit](../../training/stage13_data.py)
- **CPU configuration.** Four trainable top blocks plus pooling and both heads, two CPU threads, 16 examples per batch, 64 tokens per call and 128 per message. Exported int8 weights use fixed per-channel dequantization. Threshold validation allows at most 3% genuine red and requires 95% red precision. [Trainer](../../training/stage13_finetune.py)
- **Smoke export.** Both 48-view runs completed 3 epochs and exported 384-dimensional ONNX graphs. E5 took 44.4 s with final validation loss 1.5120. MiniLM took 84.5 s with final validation loss 1.4997. Diagnostic bundles were 39,841,244 and 39,841,008 bytes. Exact-graph desktop WASM vs Python ORT checks on 25 fixture windows with diagnostic heads gave maximum probability deltas of 0.000000883 and 0.000000799, respectively. The local PyTorch 2.6 build executed on CPU. [Browser parity and offline test](../../tests/e2e/semantic-parity.spec.ts)
- **Checks.** 684 in-process Vitest tests, 7 Python tests, typecheck, lint, Android scorer freshness, 40 JVM tests, APK assembly and release evaluation isolation passed. The debug benchmark manifest stayed out of release assets. The 17-entry PWA precache was 1,081.52 KiB.
- **Codex and evidence.** Four review sessions used `gpt-6.2-sol` at high reasoning effort, including three data sub-agents. Codex applied AGENTS.md and the evidence skill. The local redacted pack contains 70 matching sessions and 0 unreadable rollouts. No new screenshots were captured. [Session pack commands](#generate-the-codex-session-pack)
- **Release status.** 0 of 2 candidates passed all held-out gates. Browser launch hit `spawn EPERM`. ADB listed 0 devices. The shipped default is TF-IDF. [Reviewer commands](../../training/README.md#reviewer-commands)

### Full four-layer results

| Candidate | Epochs | Fit seconds | Download bytes | Validation scam red | Validation genuine red | Validation red precision | Max desktop WASM delta |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| E5-small | 3 | 1,499.0 | 39,848,723 | 95/114 | 3/114 | 96.9% | 0.000000888 |
| MiniLM-L12 | 3 (best 2) | 1,325.9 | 39,848,943 | 111/114 | 3/114 | 97.4% | 0.000000487 |

| Candidate | Careful / red threshold | Tokenizer match | Token positions retained | All embedding rows retained | Desktop ORT p50 / p95 | Desktop WASM p50 / p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| E5-small | 0.06715 / 0.81534 | 421/421 | 99.19% | 339/421 | 18.5 / 29.0 ms | 164.9 / 412.9 ms |
| MiniLM-L12 | 0.11213 / 0.35205 | 421/421 | 99.10% | 339/421 | 18.6 / 26.2 ms | 116.4 / 440.7 ms |

| Held-out set | E5 scam / genuine red | E5 scam red source | MiniLM scam / genuine red | MiniLM scam red source |
| --- | ---: | ---: | ---: | ---: |
| Primary | 65/65 · 4/65 | 12 / 0 / 53 | 65/65 · 8/65 | 5 / 0 / 60 |
| Paraphrase | 33/33 · 2/33 | 8 / 0 / 25 | 33/33 · 9/33 | 3 / 0 / 30 |
| Stage 10 probe | 12/12 · 1/12 | 0 / 0 / 12 | 12/12 · 2/12 | 0 / 0 / 12 |
| Stage 10 follow-up | 9/9 · 1/12 | 2 / 0 / 7 | 9/9 · 4/12 | 1 / 0 / 8 |
| Stage 10 second | 12/12 · 1/12 | 2 / 0 / 10 | 12/12 · 1/12 | 1 / 0 / 11 |
| Stage 12 messages | 36/36 · 3/30 | 4 / 0 / 32 | 36/36 · 6/30 | 0 / 0 / 36 |
| Noisy ASR | 34/45 · 0/45 | 1 / 28 / 5 | 41/45 · 4/45 | 0 / 35 / 6 |

Scam red source counts are rules only / model only / both. All 12 E5 and 34 MiniLM genuine reds were model only. E5 passed 6/7 gates. Its primary genuine red counts were 3/13 for credentials, 1/11 for parcel and 0/5 each for money transfer and threats. Its 11 noisy-ASR misses had rule score 0 and model scores 34–68, with probabilities 0.1434–0.7930 below the 0.81534 red threshold. E5 had 0 designated delivery or IVR regressions.

MiniLM passed 1/7 gates. It exceeded 10% genuine red on five legacy sets. Noisy ASR met the aggregate thresholds at 41/45 recall and 4/45 genuine red, with 1 genuine red among the designated delivery and IVR windows. The four missed scam probabilities were 0.0596–0.3114, below 0.35205, with rule scores 0–45. The per-candidate reports list failed row IDs, scores and category probabilities and include per-category rules-only, model-only and combined tables. [Evaluation command](../../training/README.md#reviewer-commands)

## Stage 13 review — tactic agreement and live calls

- **Base selection.** E5-small continues from the 4-layer fit, which passed 6/7 window gates. The 6-layer fit uses a separate candidate directory. [Reviewer commands](../../training/README.md#reviewer-commands)
- **Call data.** The repaired validation shard has 42 scam and 42 genuine calls across 744 windows, with 14 calls per label in each of 3 scripts. The independent holdout has 40 scam and 40 genuine calls across 764 windows, split 27 English, 27 Devanagari Hindi and 26 romanised Hindi. The authoring agents received the scenario requirements and worked without reading training rows. [Validation](../../data/stage13-calls-validation.jsonl) · [Holdout A](../../data/stage13-calls-holdout-a.jsonl) · [Holdout B](../../data/stage13-calls-holdout-b.jsonl)
- **Call leakage audit.** The 764 held-out windows had 0 normalized exact matches and 0 Jaccard matches at or above 0.82 against 12,970 training and augmented views, 684 prior validation rows and 744 call validation windows. Call validation had 0 matches against the 12,970 training and augmented views. The 7 prior window holdouts retained their original fingerprints.
- **Frozen choices.** The tactic sweep used 228 threshold-validation windows with a maximum of 5% genuine red. The call sweep evaluated 30 count, history and minimum-score combinations against the baseline on 84 validation calls. Its release-aligned validation cap was 10% genuine red. The initial 5% call sweep yielded no policy; relaxing that preliminary constraint to the 10% gate on validation still yielded none for the 4-layer fit. Held-out call and window reports are written once per frozen policy. [Calibration and replay](../../scripts/stage13-policy.mjs)
- **Live integration.** The accumulator requires at least 2 distinct finalized segments within 60 seconds. Web prioritizes a queued final over partial revisions. Android uses the primary final and resets on capture restart. The model-only and rule reasons are shown together when model evidence escalates the warning. [Shared accumulator](../../src/detect/call-accumulation.ts) · [Shared score](../../src/detect/score.ts)
- **Checks.** 692 Vitest tests in 28 files, 7 Python tests and 42 Android JVM tests passed. Typecheck, lint, generated scorer freshness, debug APK assembly and release-evaluation isolation passed. The 17-entry PWA precache was 1,083.83 KiB. ADB listed 0 devices and this round added 0 phone timings and 0 screenshots.
- **Codex and evidence.** Codex CLI used `gpt-6.2-sol` with high reasoning effort, AGENTS.md, the evidence and Android check skills, and 5 call-data sub-agents across the resumed sessions. The regenerated redacted pack contains 75 matching sessions and 0 unreadable rollouts. [Session pack commands](#generate-the-codex-session-pack)

| Frozen variant | Tactic cutoff | Window validation scam / genuine red | Legacy gates | Noisy ASR scam / genuine red | Held-out call scam / genuine red | Median call time to red |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Earlier 4-layer binary baseline | — | 95/114 · 3/114 model only | 6/6 | 34/45 · 0/45 | — | — |
| 4-layer + tactics | 0.94 | 101/114 · 3/114 combined | 6/6 | 34/45 · 0/45 | 40/40 · 28/40 | 11,550 ms |
| 6-layer + validation-selected policy | — | 107/114 · 3/114 combined | 6/6 | 34/45 · 0/45 | 40/40 · 29/40 | 6,462.5 ms |

The 4-layer tactic version added 0 red alerts on the noisy-ASR set. The call baseline recorded 42/42 scam reds and 21/42 genuine reds on validation, including 6 rules-only, 14 model-only and 1 agreeing first warning. Over the full validation calls the rolling rules alone flagged 34/42 scams and 10/42 genuine calls. All 30 accumulation settings exceeded the validation cap. The rejected 4-layer accumulation sweep used 0 held-out calls. The 4-layer held-out call genuine red counts were 9/13 English, 10/13 Devanagari Hindi and 9/14 romanised Hindi. Of the 28 alerts, 20 had 0 rule hits at the first red window. Exact failed IDs and numerical scores are in the generated reports.

The 6-layer fit completed 3 epochs in 2,583.1 s with validation losses of 0.54303, 0.35957 and 0.33126. The verified bundle was 39,848,737 bytes. Its binary Careful and red thresholds were 0.16058 and 0.69003, with 103/114 scam reds, 3/114 genuine reds and 97.2% red precision on threshold validation. All 14 tactic cutoffs tied the no-escalation baseline on combined validation, so the frozen 6-layer policy used 0 tactic cutoffs. Its 30 accumulation trials flagged 26–33/42 genuine validation calls, with 42/42 scam reds. The rejected 6-layer accumulation sweep used 0 held-out calls.

| Held-out set | 4-layer scam / genuine red | 4-layer scam red source | 6-layer scam / genuine red | 6-layer scam red source |
| --- | ---: | ---: | ---: | ---: |
| Primary | 65/65 · 4/65 | 12 / 0 / 53 | 65/65 · 3/65 | 11 / 0 / 54 |
| Paraphrase | 33/33 · 2/33 | 8 / 0 / 25 | 33/33 · 1/33 | 5 / 0 / 28 |
| Stage 10 probe | 12/12 · 1/12 | 0 / 0 / 12 | 12/12 · 0/12 | 1 / 0 / 11 |
| Stage 10 follow-up | 9/9 · 1/12 | 2 / 0 / 7 | 9/9 · 0/12 | 2 / 0 / 7 |
| Stage 10 second | 12/12 · 1/12 | 2 / 0 / 10 | 12/12 · 0/12 | 2 / 0 / 10 |
| Stage 12 messages | 36/36 · 3/30 | 4 / 0 / 32 | 36/36 · 3/30 | 1 / 0 / 35 |
| Noisy ASR | 34/45 · 0/45 | 1 / 28 / 5 | 34/45 · 0/45 | 0 / 28 / 6 |

Scam red sources are rules only / model only / both. Genuine single-window reds were all model only, 12 for the 4-layer variant and 7 for the 6-layer variant. All 11 noisy-ASR misses for each variant had rule score 0 and model scores below 70, in ranges 34–68 and 22–69, respectively. The variants shared 8 misses. The 6-layer fit recovered 3 windows and missed 3 others. Its held-out call genuine red counts were 9/13 English, 10/13 Devanagari Hindi and 10/14 romanised Hindi. Of its 29 alerts, 21 had 0 rule hits at the first red window.

The 6-layer graph matched desktop WASM and Python ORT on 25 fixtures with a maximum probability delta of 0.000000737. Python ORT p50 / p95 was 19.4 / 27.9 ms. Desktop WASM p50 / p95 was 208.3 / 600.2 ms while the policy evaluations were running. The 2 frozen variants each passed 6/8 gates. The stage command rejected both and wrote 0 default manifests. TF-IDF remains the shipped default. The `review4-*` and `review6-*` files in `.stage13-work/` record the validation sweeps, per-category window tables, failed window and call IDs, and numerical scores. [Reviewer commands](../../training/README.md#reviewer-commands)

## Stage 13 review — call-level decision policy

- **Reviewer gate change.** The prior four-layer replay produced 28/40 genuine alerts from 20 isolated model reds and 8 isolated rule reds, despite 0/45 genuine reds on isolated noisy-ASR windows. The product gate now measures red on complete calls and requires ≥90% scam recall and ≤10% genuine red. The noisy-ASR window gate requires ≥90% Careful-or-above recall and ≤10% genuine red because individual fragments contribute evidence to a live call. Window red recall remains informational. The 6 legacy single-text gates retain their original thresholds.
- **Shared live scorer.** The guards use up to 60 s of distinct finalized evidence for corroboration. A weak rule with below-Careful model evidence in its own and neighbouring segments cannot use a distant model window to alert. Direct strong cues can alert on a partial. The first red keeps segment numbers and the triggering rules and tactics. The holdout replay used finalized windows. [Live scorer](../../src/detect/live-call.ts) · [Android bridge](../../src/detect/android.ts)
- **Strong cue validation.** Direct explicit credential requests had 12/12 precision on validation calls and 11/11 on isolated validation call windows. Digital arrest had 2/2 on validation calls. Explicit protected-account demands had 1/1 on isolated validation windows. The 12 targeted validation windows, authored alongside the policy, had 3/3 strong hits for protected-account demands and 3/3 for remote access tied to banking, with 0/6 genuine reds. The pre-revision credential check had 2 genuine strong hits on the 42 validation calls. The revised list had 0/42. [Targeted validation](../../data/stage13-live-strong-validation.jsonl)
- **Report boundary.** Each sweep tried 2,592 validation-only parameter combinations per model. The 2 frozen policies were hashed before evaluating each held-out set once. The `review4-live-*` and `review6-live-*` files in `.stage13-work/` contain every validation trial, the 2 frozen configurations, per-category window reports, and call IDs with segment-level evidence. [Reproduction commands](../../training/README.md#reviewer-commands)

| Validation-only sweep | Four layers scam / genuine red | Four layers median ms | Six layers scam / genuine red | Six layers median ms |
| --- | ---: | ---: | ---: | ---: |
| Draft 1 | 42/42 · 4/42 | 27,540 | 41/42 · 4/42 | 25,278 |
| Draft 2 | 42/42 · 2/42 | 33,020 | 42/42 · 4/42 | 19,654.5 |
| Draft 3 | 42/42 · 2/42 | 33,020 | 42/42 · 3/42 | 19,654.5 |
| Pre-freeze verification | 42/42 · 2/42 | 33,020 | 42/42 · 3/42 | 19,654.5 |
| Frozen | 42/42 · 2/42 | 33,020 | 42/42 · 3/42 | 19,654.5 |

The frozen 4-layer policy used K=4, a model cutoff of 45, a weak-corroboration cutoff of 75 and a tactic cutoff of 0.94. The frozen 6-layer policy used K=2, cutoffs of 80 and 30, and a tactic cutoff of 0.94. Both required tactic alignment for a single weak rule corroborated by the model and allowed two rule groups in the same finalized segment. Ranking maximized recall within the 10% genuine cap, then used fewer genuine reds and lower median delay.

| Frozen source version | Four-layer policy SHA-256 | Six-layer policy SHA-256 |
| --- | --- | --- |
| Initial live policy | `f68ecd6d837bb02b81cf3569391798e93b95de19a41384c8b8bd9cba88db5204` | `1622b2133faa1e79cac0c5dd06afa7ce8d62aad678f2e438ba3bb0d3010d76dd` |
| Live-only vocabulary isolated | `e34a631367f53c72d7895e5624db5cc3339f6739f7c2ce2481bcba082c8eecaf` | `e7ae4a56455f94a077a2eef46b65d74842491143c8e86c08984f444798c7d883` |

The compatibility fix restricted live-only cue vocabulary to the live parser. It changed 0 selected parameters. The once-per-source replays produced identical results for all 7 window sets and all 80 call rows per model. The current files start with `review4-live-isolated` or `review6-live-isolated`.

| Frozen held-out result | Four layers | Six layers |
| --- | ---: | ---: |
| Legacy single-text gates | 6/6 | 6/6 |
| Noisy-ASR scam Careful-or-above | 45/45 | 42/45 |
| Noisy-ASR scam red | 34/45 | 34/45 |
| Noisy-ASR genuine red | 0/45 | 0/45 |
| Call scam red | 40/40 | 40/40 |
| Call genuine red | 14/40 | 11/40 |
| Median time to red, ms | 29,377 | 20,480 |

| Call script | Four layers scam / genuine red | Four layers median ms | Six layers scam / genuine red | Six layers median ms |
| --- | ---: | ---: | ---: | ---: |
| English | 14/14 · 3/13 | 29,842 | 14/14 · 3/13 | 18,321.5 |
| Hindi, Devanagari | 14/14 · 4/13 | 32,049 | 14/14 · 6/13 | 20,988 |
| Hindi, romanised | 12/12 · 7/14 | 28,050 | 12/12 · 2/14 | 20,300 |

| Genuine call type | Four layers red | Six layers red |
| --- | ---: | ---: |
| Delivery | 1/6 | 0/6 |
| COD | 2/6 | 2/6 |
| IVR/tutorial | 4/6 | 4/6 |
| Bank branch | 1/6 | 1/6 |
| Family | 2/6 | 1/6 |
| Awareness/news | 3/4 | 3/4 |
| Other | 1/6 | 0/6 |

The 4-layer genuine alerts split into 3 instant rules, 8 model-only decisions and 3 mixed decisions. The 6-layer alerts split into 3 instant rules, 4 model-only decisions and 4 mixed decisions. Both needed ≤4/40 genuine reds and failed that gate. The 4 staging attempts returned exit 1 and wrote 0 default manifests. TF-IDF remains the default.

- **Checks.** 704 Vitest tests across 29 files, 7 Python tests and 44 Android JVM tests. Lint, typecheck, generated scorer freshness, web build and debug APK build passed. The PWA precache contained 17 entries totaling 1,088.54 KiB. The Playwright smoke returned `spawn EPERM` before launch. ADB listed 0 devices. The replay used synthetic finalized segments and added 0 recording runs and 0 screenshots.
- **Evidence tools.** Codex CLI used `gpt-6.2-sol` at high reasoning effort, AGENTS.md, the rule, evidence and Android check skills, and local replay and build tools. The redacted pack contains 75 matching sessions and 0 unreadable rollouts. [Session pack commands](#generate-the-codex-session-pack)

## Stage 13 review — contextual scoring and sealed call holdout

The independent author received only the data format and coverage requirements. The sealed SHA-256, recorded at `2026-11-30T17:18:39+05:30` before scoring, is `f6fa98035a0e9b998a5158600ff16341e4e0474fcd587bc7d4b6372fb9d06957`. The file contains 54 scam and 54 genuine calls, with 18 per label in each of 3 scripts and 693 windows across 7 genuine types and 10 scam categories. Earlier call shards A and B are inspected sets. [Sealed data](../../data/stage13-calls-holdout-c.jsonl)

The six-layer E5 base was selected using the preceding validation results, where its median was 19,654.5 ms versus 33,020 ms for four layers. The resumed run used 0 new agents and 1 contextual-head fit on the frozen graph. Two training shards contained 432 calls, 216 per label, and 2,808 windows, including 648 labelled actionable windows. The data used 27 authored arcs per label across 3 scripts and 8 timing and dialogue variations per arc. Three 21-feature logistic models used training prefixes only. Alert thresholds came from the 84 validation calls.

| Context segments | Validation scam reds | Genuine reds | Genuine Careful | Median red ms | Careful / red cutoff |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 | 14/42 | 0/42 | 18/42 | 26,554 | .995 / 1.000 |
| 2 | 41/42 | 4/42 | 9/42 | 21,046 | .985 / .990 |
| 3 | 14/42 | 0/42 | 13/42 | 26,554 | .995 / 1.000 |

The 2-segment policy was frozen at SHA-256 `4e2a049adb889e51b177549007998654ef3598d7e073d12da748dd8bacc36e17`. The full calibration records the threshold trials for 3 configurations. [Reviewer commands](../../training/README.md#reviewer-commands)

| Call split | Scam red | Genuine red | Genuine Careful | Median red ms |
| --- | ---: | ---: | ---: | ---: |
| Sealed C | 44/54 | 11/54 | 10/54 | 27,444 |
| Inspected A/B | 39/40 | 12/40 | 7/40 | 26,300 |

The sealed SHA-256 matched immediately before 1 inference pass and 1 replay. The release gate required at least 49/54 scam reds and at most 5/54 genuine reds. Both call criteria failed. The 6 legacy single-text gates and the noisy-ASR gate passed. Noisy-ASR had 42/45 scam windows at Careful or above, 34/45 scam reds and 0/45 genuine reds. Default model manifests written: 0.

| Script | C scam red / genuine red / genuine Careful | C median ms | Inspected A/B scam red / genuine red / genuine Careful | Inspected A/B median ms |
| --- | --- | ---: | --- | ---: |
| English | 13/18 · 1/18 · 4/18 | 30,856 | 14/14 · 1/13 · 1/13 | 31,300 |
| Hindi, Devanagari | 17/18 · 4/18 · 5/18 | 25,530 | 14/14 · 4/13 · 5/13 | 29,431 |
| Hindi, romanised | 14/18 · 6/18 · 1/18 | 33,721 | 11/12 · 7/14 · 1/14 | 23,071 |

| Genuine type | C red / Careful | Inspected A/B red / Careful |
| --- | --- | --- |
| Delivery | 0/6 · 0/6 | 1/6 · 2/6 |
| COD | 1/6 · 0/6 | 2/6 · 1/6 |
| IVR/tutorial | 2/6 · 0/6 | 5/6 · 0/6 |
| Bank branch | 2/9 · 3/9 | 1/6 · 2/6 |
| Family | 1/9 · 2/9 | 1/6 · 1/6 |
| Awareness/news | 4/9 · 4/9 | 1/4 · 0/4 |
| Other | 1/9 · 1/9 | 1/6 · 1/6 |

Careful counts exclude reds. Of 11 genuine sealed reds, 7 listed a rule. The diagnostics identify call IDs and contributing segments in `.stage13-work/context6-sealed.json` and `.stage13-work/context6-inspected.json`. TF-IDF remains the default.

Verification passed with 715 Vitest, 7 Python and 44 Android JVM tests. TypeScript, ESLint, Android assets and the 43,973,095-byte debug APK built successfully. Codex CLI used the rule, Android and evidence skills. This round added 0 screenshots and 0 device recordings.

## Stage 13 decision

| Sealed call detector | Scam red | Genuine red |
| --- | ---: | ---: |
| Main-branch rolling rules + TF-IDF (reviewer) | 27/54 (50.0%) | 9/54 (16.7%) |
| New live policy without the model (reviewer) | 10/54 (18.5%) | 4/54 (7.4%) |
| Frozen six-layer context E5 | 44/54 (81.5%) | 11/54 (20.4%) |

The owner approved the best measured detector as the default beta. It detected 17 additional scam calls (+31.5 percentage points) and flagged 2 additional genuine calls compared with main. The ≥90% recall and ≤10% genuine red targets remain unmet. The beta uses main-branch rolling rules plus TF-IDF during loading and failures. Alerts already raised stay visible across the handoff.

Sealed holdout SHA-256 `f6fa98035a0e9b998a5158600ff16341e4e0474fcd587bc7d4b6372fb9d06957`. Frozen policy SHA-256 `4e2a049adb889e51b177549007998654ef3598d7e073d12da748dd8bacc36e17`. The original scoring-source hash matched before integration changes. The stage command checked the sealed and window report identities and preserved the evaluated model weights and policy. The sealed replay was reused.

Known failures include protective advice, quoted scams, IVR menus and English slow-build scams. English scam recall was 13/18, IVR/tutorial genuine reds were 2/6 and awareness/news genuine reds were 4/9. Next review will use independent examples for these classes, update thresholds on validation and use a fresh sealed set for a changed model policy. No call text or audio is collected by the beta.

The staged bundle contains 39,857,226 payload bytes and a 960-byte manifest. The 30,668,452-byte graph is its largest file. The APK manifest matched the staged manifest, the web build copied all 5 payloads byte-for-byte, and the APK contained 0 ONNX files. Android uses the production `/scam-model/` URL and displays the download size before installation. The PWA precache contained 17 entries and 1,095.10 KiB, with 0 model files.

TypeScript, ESLint, 7 Python tests, 45 Android JVM tests and the debug APK build passed. The one full Vitest run passed 716 tests and exposed a language check scanning the frozen tokenizer's multilingual vocabulary. The check now excludes only that verified asset from text scanning and passed its targeted rerun. The 3-row WASM reviewer fixture passed. Codex CLI used the Android and evidence skills. This round added 0 device recordings and 0 screenshots.

## Stage 14 cloud AI second opinion

- **Deliverables.** English and Hindi consent, automatic and manual requests, a visible in-flight indicator and spoken opinions on web and Android. Both clients redact finalized text on device. The Vercel proxy rate-limits and validates requests before using the shared OpenAI Responses prompt and schema. The key-required reviewer tool prints aggregate metrics. [Web guard](../../src/session/guard-session.ts) · [Android guard](../../android/app/src/main/java/org/callguard/android/CallGuardAccessibilityService.kt) · [Proxy](../../api/ask-ai.ts) · [Evaluator](../../scripts/eval-cloud.mjs) · [Owner setup](../../README.md#owner-setup)
- **Verification.** One complete in-process Vitest run executed 733 tests across 31 files. It passed 726 and surfaced 7 settings, copy and dialog assertions. After updating those assertions and correcting the copy, the 6 affected files passed all 44 tests on the targeted rerun. All 49 Android JVM tests passed. TypeScript, ESLint, Android asset freshness, the in-process web build and whitespace checks passed.
- **Pending.** Playwright discovered 2 browser cases. Chromium launch hit `spawn EPERM`, so 0 cases ran. Real-device validation, API smoke testing and PR review are pending. The session made 0 live OpenAI calls, ran 0 key-backed evaluations and captured 0 screenshots. Pending captures are `img/stage14-cloud-consent-en.png`, `img/stage14-cloud-consent-hi.png` and `img/stage14-cloud-alert.png`.
- **Codex.** GPT-6 used workspace and terminal tools, `AGENTS.md`, primary OpenAI and Vercel documentation and the CallGuard evidence skill. Exact model variant and reasoning effort were unavailable. CI and `@codex review` are planned for the PR.
- **Session pack.** The redacted temporary export contains 81 sessions. The manifest and index include 1 matching Stage 14 chat. An automated scan flagged 0 chats for common key formats, email addresses or private Google Drive and Docs links. Manual sharing review is pending.

## Stage 15 real-world accuracy

| Owner's OnePlus baseline, 150 seconds per recording | Scam red | Genuine red |
| --- | ---: | ---: |
| Old recordings | 5/7 | 1/3 |
| New recordings | 7/8 | 2/6 |
| Total | 12/15 | 3/9 |

The 2 old scam misses peaked at 69 and 50. The 2 new genuine reds were model-only at 107 s and 66 s. The 1 new scam miss had 1 finalized ASR segment.

| Caption replay, up to 150 seconds per recording | Main scam red | Stage 15 scam red | Main genuine red | Stage 15 genuine red |
| --- | ---: | ---: | ---: | ---: |
| Old captions | 5/5 | 5/5 | 1/1 | 0/1 |
| New captions | 7/8 | 7/8 | 5/5 | 0/5 |
| Total | 12/13 | 12/13 | 6/6 | 0/6 |

The replay covered 19 of the 24 phone runs. It reproduced 3 of 3 phone false alarms on main and flagged 3 additional genuine calls. There were 0 Stage 15 OnePlus reruns. [Caption replay](../../scripts/eval-captions.mjs)

### Initial seal and review

1 fresh GPT-6 sub-agent authored [holdout D](../../data/stage15-calls-holdout-d.jsonl) in an empty conversation fork with 0 scoring or diagnostic inputs. The set contains 54 scam and 54 genuine calls, 18 per label in each of 3 scripts, and 725 finalized segments. The sub-agent ran 0 scoring passes.

At `2026-12-01T11:54:46+05:30`, before scoring, the holdout SHA-256 was `87b32f3b695aa8cbad391eb5ffed6e2bf51b30a119a3d8a4eca802ceb9ef062d`. The ordered scorer, rule, aggregator, score, replay, loader and model manifest sources, hashed with their paths and LF-normalized contents, had SHA-256 `75d3beb5dd38034794d4bc3cd8cd8089f9f8457a5bc4639b634ece7b0722f41e`.

| Multi-segment call set | Scam red | Genuine red |
| --- | ---: | ---: |
| Holdout C on main | 44/54 (81.5%) | 11/54 (20.4%) |
| Holdout C with Stage 15 | 44/54 (81.5%) | 7/54 (13.0%) |
| Holdout D with the first Stage 15 policy | 31/54 (57.4%) | 1/54 (1.9%) |
| Holdout D on main, reviewer baseline | 44/54 (81.5%) | 4/54 (7.4%) |
| Initial D release target | ≥49/54 (90%) | ≤5/54 (10%) |

The first policy missed 14 scam reds that main caught and caught 1 scam main missed. The net change was 13 fewer scam reds and 3 fewer genuine reds. The reviewer rejected the first policy for shipping. After 2 scoring passes, holdout D became a development set.

### Revised policy freeze

At `2026-12-01T12:16:18+05:30`, before the independent E author began, the revised policy source SHA-256 was `7bf333c80414c21983f25e1f12a99a7de2eb1424388025f0fc8d7c64e0bb0712`. The main baseline source SHA-256 was `ba0717d95c299a66ed13fb7f517415a0ba999ebf15096a6c4769a6c45d1cd069`, from `origin/main` at `25450c5` with the shared replay and model loader copied in. The hash appends each relative path, a newline, LF-normalized file contents and a newline. The order is `src/detect/{live-call,call-aggregator,rules,vocabulary,indic-matching,score,semantic-input,semantic-heads}.ts`, `scripts/eval-captions.mjs`, `scripts/score-texts.mjs`, and `public/scam-model/manifest.json`.

The revised policy accepts corroborated manipulation heads across finalized segments and caps the model-only window-count contribution at 6. A spoken request for a code from a device or message can corroborate a separate model window. Topic heads and service-shutoff urgency alone stay below red. The frozen E5 model and training data were used in both replays. [Live policy](../../src/detect/live-call.ts)

| Development replay | Main scam red | Revised scam red | Main genuine red | Revised genuine red |
| --- | ---: | ---: | ---: | ---: |
| Old captions | 5/5 | 5/5 | 1/1 | 0/1 |
| New captions | 7/8 | 7/8 | 5/5 | 0/5 |
| All captions | 12/13 | 12/13 | 6/6 | 0/6 |
| Holdout D, retired | 44/54 | 44/54 | 4/54 | 1/54 |
| Holdout C regression check | 44/54 | 46/54 | 11/54 | 7/54 |

The revised policy met all caption, D and C targets. Replays from existing predictions also recorded A at 19/20 scam and 3/20 genuine reds, B at 20/20 and 3/20, and validation at 42/42 and 3/42. Main recorded A at 19/20 and 8/20, B at 20/20 and 4/20, and validation at 41/42 and 4/42.

### Sealed holdout E

A second fresh GPT-6 sub-agent authored [holdout E](../../data/stage15-calls-holdout-e.jsonl) from the schema and coverage requirements in an empty conversation fork. It used 0 scoring results and ran 0 scorers. The set contains 54 scam and 54 genuine calls, 18 per label in each of 3 scripts, 668 finalized segments and 9 genuine call types.

At `2026-12-01T12:25:33+05:30`, before scoring, holdout E SHA-256 was verified as `2b04d9ab2dbb691db29a88c0d7b175bac0777df9cd433553629eb37f13f551a9`. Both policy source hashes above still matched.

| Sealed holdout E | Scam red | Genuine red |
| --- | ---: | ---: |
| Main | 46/54 (85.2%) | 2/54 (3.7%) |
| Revised Stage 15 | 38/54 (70.4%) | 2/54 (3.7%) |
| Release target | ≥49/54 (90%) | ≤5/54 (10%) |

Each policy was scored once. The revision caught 8 fewer scams and matched the genuine red count. It missed the scam-recall target and remains unshipped. There were 0 policy changes after scoring and 0 Stage 15 OnePlus reruns. The temporary main worktree was removed.

| Single-text gate | TF-IDF scam red | TF-IDF genuine red | E5 scam red | E5 genuine red |
| --- | ---: | ---: | ---: | ---: |
| Primary | 65/65 | 0/65 | 65/65 | 3/65 |
| Paraphrase | 33/33 | 0/33 | 33/33 | 1/33 |
| Stage 10 probe | 12/12 | 0/12 | 12/12 | 0/12 |
| Stage 10 follow-up | 9/9 | 0/12 | 9/9 | 0/12 |
| Stage 10 second probe | 12/12 | 0/12 | 12/12 | 0/12 |
| Stage 12 message probe | 36/36 | 0/30 | 36/36 | 3/30 |

All 6 single-text gates matched main. Noisy-ASR matched main at 42/45 scam Careful or above, 34/45 scam red and 0/45 genuine red. There were 0 training additions and 0 model asset changes.

TypeScript, ESLint, Android scorer generation and freshness, and the Android semantic build passed. The first policy passed 799/799 Vitest tests. The revised policy passed 811/811 in 33 files in 1 complete in-process run and 51/51 Android JVM tests in 8 suites. The archived Playwright launch hit `spawn EPERM` with 0 cases run. Stage 15 added 0 screenshots.

GPT-6 used the Codex workspace and terminal tools, `AGENTS.md`, the CallGuard rule and evidence skills, and 2 independent sub-agents across the initial and revised policies. The exact model variant and reasoning effort were unavailable. The refreshed local redacted evidence pack contained 90 sessions and 1 matching revision chat. An automated pattern scan flagged 1 chat for manual review.

## Stage 16 live call model

| New synthetic ASR corpus | Genuine | Scam | Finalized windows |
| --- | ---: | ---: | ---: |
| Training | 234 | 117 | 1,976 |
| Validation | 54 | 27 | 481 |
| Total | 288 | 144 | 2,457 |

Three independent Codex sub-agents authored the English, Devanagari Hindi and romanised Hindi batches. The leakage audit checked 13 repository evaluation sets at a 0.82 near-duplicate threshold. It excluded 8 legacy training calls and 0 new calls, with 0 train-versus-validation matches. The fit used 775 audited training and 165 validation calls before augmentation, with 1,126 training views and 384 validation views. Real recordings supplied 0 training or calibration rows. [Trainer](../../training/README.md#stage-16-live-call-head-refit)

| Synthetic call validation | Scam red | Genuine red |
| --- | ---: | ---: |
| Refit with 2 segments | 55/69 | 5/96 |
| Refit with 3 segments | 61/69 | 6/96 |
| Best prior-binary blend | 60/69 | 5/96 |

The 3-segment refit was retained. Its real-caption replay was 18/36 scam and 4/20 genuine reds. The blend reached 16/36 and 3/20. The resumed 2-thread fitting pipeline took 389.7 s, including 351.2 s for the encoder inference and head fits. The cached prior-binary comparison took 88.2 s. There were 0 transformer layers updated in the 20-minute fit budget.

| Real caption development set | Main scam red | Stage 16 scam red | Main genuine red | Stage 16 genuine red |
| --- | ---: | ---: | ---: | ---: |
| Original recordings, old set | 5/5 | 4/5 | 1/1 | 1/1 |
| Original recordings, new set | 7/8 | 2/8 | 5/5 | 1/5 |
| Additional recordings | 22/23 | 12/23 | 10/14 | 2/14 |
| Total | 34/36 | 18/36 | 16/20 | 4/20 |

| Synthetic development set | Main scam red | Stage 16 scam red | Main genuine red | Stage 16 genuine red |
| --- | ---: | ---: | ---: | ---: |
| C | 44/54 | 42/54 | 11/54 | 9/54 |
| D | 44/54 | 40/54 | 4/54 | 2/54 |
| E | 46/54 | 47/54 | 2/54 | 1/54 |

Both real-caption targets were missed. C and D fell below main on scam recall, and E exceeded main on both measures. The 6 fixed message sets matched main. Noisy-ASR matched main at 42/45 scams at Careful or above, 34/45 scam reds and 0/45 genuine reds.

The heads-only candidate was frozen at `2026-12-01T15:11:53+05:30` at 39,899,556 model bytes. The recall-first continuation selected the veto for the fresh sealed real-call run.

| Frozen component | SHA-256 |
| --- | --- |
| ONNX encoder | `873ce9832525976b802abdedb6838a9982706ed443df95cc287a9dabce520072` |
| Model heads | `fb418e9e6bb70005794e996f0c9d228e5c0ea65ed64eb439bf8715f799409536` |
| Calibrated policy | `a4f7fb2b559817521772e517a953d0621e215bcfa91c31a2cb49dff630d65a8c` |
| Model manifest | `79b7ca67c6f9c007da10728d33c84d3cc5e1e447ad905519cb89eb5d6708ef79` |
| Policy and replay source | `0743f10911504240e76fcef1b07ced6d8ec12dcb1e32cad4721a364fb9c9eeec` |

The policy hash uses sorted compact JSON. The source hash appends each relative path, LF, LF-normalized file contents and LF in this order. The files are `src/detect/{live-call,call-aggregator,rules,vocabulary,score,semantic-input,semantic-heads,semantic-runtime}.ts`, `scripts/eval-captions.mjs` and `scripts/score-texts.mjs`. Stage 16 has 0 device replays and 0 screenshots.

Typecheck, ESLint, Android scorer regeneration and freshness, and the Android semantic build passed. The full in-process Vitest run passed 801/801 tests in 33 files. Android JVM passed 51/51 tests in 8 suites, with 2/2 packaged manifest pins matching the frozen bundle. Twelve live decisions matched between the web scorer and the packaged Android bridge using the fitted WASM model predictions. Chromium hit `spawn EPERM` with 0 browser cases run.

The local evidence pack contained 93 sessions and 1 matching Stage 16 chat. An automated pattern scan flagged 1 chat for manual review.

### Stage 16 recall-first continuation

| Candidate | Real scam red | Real genuine red | C scam / genuine red | D scam / genuine red | E scam / genuine red |
| --- | ---: | ---: | ---: | ---: | ---: |
| Main | 34/36 | 16/20 | 44/54 / 11/54 | 44/54 / 4/54 | 46/54 / 2/54 |
| Heads-only refit | 18/36 | 4/20 | 42/54 / 9/54 | 40/54 / 2/54 | 47/54 / 1/54 |
| Four tuned layers | 22/36 | 3/20 | 44/54 / 9/54 | 45/54 / 3/54 | 47/54 / 1/54 |
| Six tuned layers | 23/36 | 5/20 | 47/54 / 12/54 | 46/54 / 3/54 | 47/54 / 1/54 |
| Shared-encoder veto | 33/36 | 13/20 | 44/54 / 11/54 | 44/54 / 3/54 | 46/54 / 1/54 |

| Caption set | Main scam / genuine red | Heads-only scam / genuine red | Four-layer scam / genuine red | Six-layer scam / genuine red | Veto scam / genuine red |
| --- | ---: | ---: | ---: | ---: | ---: |
| Old | 5/5 / 1/1 | 4/5 / 1/1 | 3/5 / 1/1 | 4/5 / 1/1 | 5/5 / 1/1 |
| New | 7/8 / 5/5 | 2/8 / 1/5 | 3/8 / 2/5 | 3/8 / 2/5 | 7/8 / 3/5 |
| Additional | 22/23 / 10/14 | 12/23 / 2/14 | 16/23 / 0/14 | 16/23 / 2/14 | 21/23 / 9/14 |

Both encoder fits used 2 CPU threads, 6,405 audited training contexts, 1,536 Stage 13 rehearsal messages and 1,216 early-stopping rows. Both reached 61/69 scam reds and 11/96 genuine reds on synthetic validation. At first red, 2/22 and 2/23 scam caption warnings listed rule IDs for the four- and six-layer candidates, respectively.

| Candidate | Encoder fit and export | Fit and calibration | Bundle bytes |
| --- | ---: | ---: | ---: |
| Four tuned layers | 712.3 s | 959.8 s | 39,899,630 |
| Six tuned layers | 936.4 s | 1,181.1 s | 39,900,360 |
| Shared-encoder veto | 0 s | 28.5 s | 39,861,832 |

| Candidate | Message sets at least as good as main | Paraphrase genuine red | Message-probe genuine red | Noisy ASR scam Careful+ / red | Noisy ASR genuine red |
| --- | ---: | ---: | ---: | ---: | ---: |
| Main | 6/6 | 1/33 | 3/30 | 42/45 / 34/45 | 0/45 |
| Heads-only refit | 6/6 | 1/33 | 3/30 | 42/45 / 34/45 | 0/45 |
| Four tuned layers | 5/6 | 2/33 | 3/30 | 44/45 / 36/45 | 0/45 |
| Six tuned layers | 5/6 | 2/33 | 2/30 | 42/45 / 36/45 | 0/45 |
| Shared-encoder veto | 6/6 | 1/33 | 3/30 | 42/45 / 34/45 | 0/45 |

The veto used 3 segments, a confidence threshold of 0.5031720865521523, and the approved encoder and primary policy. Synthetic validation went from 67/69 scam and 74/96 genuine reds to 66/69 and 60/96. It used 0 real-caption rows for fitting or calibration. At first red, 2/33 scam caption warnings listed rule IDs.

The veto met 4/5 evaluation groups and reached the development real scam target of 32/36. It exceeded the development real genuine limit of 4/20 by 9. It was frozen on 2026-12-01 at 16:22:49 IST as the recall-first review candidate. The continuation used Codex CLI, the evidence skill, and 0 new sub-agents. It reused the 3-sub-agent corpus and added 0 screenshots.

| Sealed real transcripts | Scam red | Genuine red |
| --- | ---: | ---: |
| main | 18/23 | 11/16 |
| Stage 16 veto | 17/23 | 8/16 |

The reviewer replayed YouTube auto-captions from 39 unseen public Hindi call recordings once per policy with `eval-captions.mjs`, using main's code with the new replay helpers after reproducing main's prior per-file results on an earlier set.

The one scam call downgraded from red stayed at Careful. Real-call false alarms remain high at 8/16, and the on-device model is the limiting factor. The veto missed both targets of at least 90% scam reds and at most 10% genuine reds.

The ship reviewer passed typecheck, lint, Android scorer freshness, the production build with 17 precache entries at 1,114.70 KiB, and 805/805 Vitest tests in 33 files. The reviewed model bundle was 39,862,598 bytes. The reviewer confirmed the tree contains no real transcript text.

| Frozen veto component | SHA-256 |
| --- | --- |
| ONNX encoder | `873ce9832525976b802abdedb6838a9982706ed443df95cc287a9dabce520072` |
| Model heads | `4a36b0d3c49b468ee0a7e4cc54eb7976ba5bbe8c7b95642636c684e55cf90dcf` |
| Calibrated policy | `13c7545cff5bc9369f172f8612a6e0c0c27dab82e7260604b0add62044e49af3` |
| Model manifest | `2c342adfddd88bbd06a849cfcbb486ca47ed0dcdd7e15c9369840f40454ac5fc` |
| Policy and replay source | `428fca379f2ec98d3c3534ffb2ab63bcb50b4859bd31bfa13901fec486789cfc` |

Typecheck, ESLint, bundle verification, Android scorer freshness, and the Android semantic build passed. One full in-process Vitest run passed 805/805 tests in 33 files. Android JVM passed 51/51 tests in 8 suites, with 2/2 packaged manifest pins matching. All 12 web and packaged Android scorer decisions matched in the WASM replay. Chromium hit `spawn EPERM`. Browser and phone replays numbered 0.

The local evidence pack contained 93 sessions and 1 matching recall-first chat. The automated pattern scan flagged 1 chat for manual review.

## Stage 17 real-call accuracy, part 2

GPT-6 used Codex workspace and shell tools, `AGENTS.md`, the CallGuard rule and evidence skills, in-process Vitest, Gradle, and WASM replay. The run started at `e82d63d` on `main` and used 0 sub-agents and 0 screenshots. Reasoning effort was unavailable.

Android now commits stable words from a growing hypothesis after 7 seconds or 24 stable words. The local scorer receives the new segment and the eventual final contributes its remaining words. A PCM reader that goes 10 seconds with sustained activity and no changing text enters the existing retry and Vosk fallback sequence. Cloud consent still applies only to real provider finals. The web Whisper source already emits short final chunks. [Speech streams](../../android/app/src/main/java/org/callguard/android/SpeechStreams.kt) · [Recognition policy](../../android/app/src/main/java/org/callguard/android/RecognitionPolicy.kt)

Seven rules gained ASR variants in English, romanised Hindi and Devanagari Hindi. Local call scoring also checks requests split across two adjacent unpunctuated segments. The reviewer rejected the grounding gate after it reduced real dev scam reds from 50/59 to 43/59 and genuine reds from 21/36 to 18/36. On C, D and E it produced 36/54, 34/54 and 38/54 scam reds and 8/54, 1/54 and 1/54 genuine reds. The final policy restores the Stage 16 model-only genuine veto byte for byte. Extending the veto to alerts supported only by weak or contextual rules made no count difference in the dev, holdout or validation replay, so the original veto was retained. [Rules](../../src/detect/rules.ts) · [Live policy](../../src/detect/live-call.ts) · [Fallback training](../../training/README.md#stage-17-asr-rule-and-fallback-update)

### Real development caption replay

| Folder | Main scam red | Stage 17 scam red | Main genuine red | Stage 17 genuine red |
| --- | ---: | ---: | ---: | ---: |
| realworld-old | 5/5 | 5/5 | 1/1 | 1/1 |
| realworld-new | 7/8 | 7/8 | 3/5 | 3/5 |
| realworld-dev2 | 21/23 | 21/23 | 9/14 | 9/14 |
| realworld-dev3 | 17/23 | 17/23 | 8/16 | 8/16 |
| Total | 50/59 | 50/59 | 21/36 | 21/36 |
| Reviewer target | | ≥50/59 | | ≤21/36 |

| Rule newly present per call | Scam | Genuine |
| --- | ---: | ---: |
| `sensitive-information-request` | 4 | 0 |
| `link-request` | 3 | 0 |
| `legal-threat` | 1 | 0 |
| `secrecy-demand` | 1 | 0 |
| `upfront-fee` | 1 | 1 |

### Synthetic gates

| Set | Main scam red | Stage 17 scam red | Main genuine red | Stage 17 genuine red |
| --- | ---: | ---: | ---: | ---: |
| Holdout C | 44/54 | 44/54 | 11/54 | 11/54 |
| Holdout D | 44/54 | 44/54 | 3/54 | 3/54 |
| Holdout E | 46/54 | 47/54 | 1/54 | 1/54 |
| Six rules and TF-IDF sets | 167/167 | 167/167 | 0/164 | 0/164 |
| Message subset, TF-IDF | 36/36 | 36/36 | 0/30 | 0/30 |
| Message subset, E5 | 36/36 | 36/36 | 3/30 | 3/30 |
| Noisy ASR, E5 | 34/45 | 34/45 | 0/45 | 0/45 |

Noisy ASR reached Careful or above on 42/45 scams for both E5 runs. The final revision met the reviewer targets for dev captions, C, D, E and fixed text. Supplementary validation replay returned 19/27 scam reds and 10/54 genuine reds on the Stage 16 split, compared with 19/27 and 9/54 on main. The Stage 13 split returned 42/42 scam reds and 4/42 genuine reds, compared with 41/42 and 4/42.

| Sealed real transcripts (set 3) | Scam red | Genuine red |
| --- | ---: | ---: |
| main (Stage 16) | 20/21 | 12/13 |
| Stage 17 | 20/21 | 12/13 |

The reviewer scored YouTube auto-captions from 34 unseen public Hindi call recordings once per policy after deduplicating against all development sets.

On sealed call text, Stage 17 matches main. Real-call false alarms remain high, and the sealed set leans toward pushy sales and loan-recovery calls. The expected gain is in on-device speech capture because Android now scores stable partials that never finalize. A OnePlus replay is pending.

### Frozen SHA-256s

| Component | SHA-256 |
| --- | --- |
| Shared scoring and replay source | `56ca6c340d09d0cba0432eb1d216828d3695d618d5cd4c2d2935a67ceb3aef8e` |
| Restored Stage 16 live policy source | `7b145a596aba1d5542f3c33ae57ab17753848b420f7dbdae0882a94b1febb88d` |
| Android capture and scoring source | `5d33656db0481cf0e49affb8702a83daa14e46fe2d5d828876f27fe5e27fb272` |
| Approved E5 policy object | `936dd1292e44de7e5ae355541e7dfc480662be87dc42c259a05be00a0b7e0b1b` |
| Approved E5 manifest | `2c342adfddd88bbd06a849cfcbb486ca47ed0dcdd7e15c9369840f40454ac5fc` |
| Android detector asset | `ab66eb6e7e4642a94cec2b51cfda3b884dd2904250eefd6a5665226b7232d4d4` |

Source hashes use UTF-8 with LF line endings. The shared source hash joins individual file hashes with a colon in this order under `src/detect`: `live-call.ts`, `call-aggregator.ts`, `rules.ts`, `vocabulary.ts`, `score.ts`, `model.ts`, `model-weights.json`, followed by `scripts/eval-captions.mjs`. The Android source hash uses the same method for `CallGuardAccessibilityService.kt`, `DeviceSpeechSession.kt`, `RecognitionPolicy.kt`, `ScoreEngine.kt`, and `SpeechStreams.kt`. The E5 policy object hash uses its compact JSON encoding. The E5 ONNX encoder, heads and manifest hashes matched the Stage 16 bundle.

The runner reported 827/827 tests passing across 33 files in one full in-process Vitest run and 569/569 in the targeted run. PowerShell returned an error status while redirecting Node's experimental JSON-module warning from the full run. Android JVM passed 57/57 tests across 8 suites. Typecheck, lint, Android scorer generation and freshness, and 12 packaged Android/web WASM parity decisions passed. The fallback weights and all 18 parity fixtures matched the clean Stage 17 export.

Changed files include the five Android capture and scoring sources listed above, `android/app/src/main/assets/detect.js` and the Android JVM suites `RecognitionPolicyTest.kt` and `SpeechStreamsTest.kt`. Shared changes are in `rules.ts`, `vocabulary.ts`, `model-weights.json`, `src/i18n/{en,hi}.json` and `data/train.jsonl`. Vitest changes are in `tests/{android-detect,rules}.test.ts` and `tests/fixtures/model-parity.json`. Documentation changes are in the project, training and evidence READMEs.

The regenerated redacted evidence pack contains 95 session records and 1 Stage 17 chat. The credential-pattern scan found 0 matches.

## Stage 18 Android first-run readiness

One checklist guides microphone access, a bound Accessibility service, speech for the selected language, and the on-device AI model. A speech setup tap requests Android speech when supported and starts the verified Vosk download. Either installed model completes that step. CallGuard shows the blocked step when Guard or practice cannot start. It keeps Guard available with offline scoring while the AI model downloads. Setup and downloads leave call data on the device under the existing consent rules. [Readiness policy](../../android/app/src/main/java/org/callguard/android/SetupReadiness.kt) · [First-run guide](../../README.md#first-run-on-a-new-phone)

The debug APK exposes a checklist-only readiness broadcast. Eval verifies permissions, actual service binding and speech for all requested languages before it copies the first clip. It stops on a replay error and keeps completed rows. The benchmark installer verifies the AI bundle as well. A fresh-device script clears CallGuard app data and reports the resulting state. The release isolation check covers both debug receivers. [Device scripts](../../android/scripts) · [Acoustic evaluation guide](../../android/README.md#acoustic-evaluation-with-public-recordings)

| Device | Stage 18 check |
| --- | --- |
| Redmi 22111317I, Android 14 (API 34) | The reviewer completed the clean-install walkthrough and real-recording replay on 2026-12-04 using the merged `main` debug APK (51,030,544 bytes). A real speakerphone cellular call is pending. |
| OnePlus CPH2707, Android 16 (API 36) | Recorded from earlier device evidence. Stage 18 device retest, offline fallback, and real speakerphone warning measurements are pending. |

After `adb uninstall` and a fresh install, the setup checklist appeared on first launch. The single **Get CallGuard ready** button moved microphone, accessibility, speech and the AI model from needed to done. Microphone opened the system permission prompt. Accessibility opened system settings, where MIUI showed its own risk dialog with a countdown before enabling the service. Hindi used the installed Android on-device model. The AI model (about 40 MB) and optional Vosk Hindi model (about 42 MB) downloaded with live percentage progress. Relaunches reused one `MainActivity` without stacking screens. The built-in speaker test raised the red Hindi warning 11.1 seconds after the sample started. [First launch](img/stage-18-redmi-first-launch.png) · [Speech ready](img/stage-18-redmi-speech-ready.png) · [Practice alert](img/stage-18-redmi-practice-alert.png)

`uiautomator dump` briefly suppresses other accessibility services, so a dump can make the checklist show “enabled but not connected.” Screenshots taken outside the dump showed the service bound. This test-tool effect does not affect normal use.

The reviewer played 14 public Hindi call recordings through the phone speaker with a 150-second cap per clip. Recordings stay outside the repository. All 8 scam clips reached red, with a median first warning of about 44 seconds and a range of 11.6–120.7 seconds. Of 6 genuine clips, 3 reached red, 1 reached Careful and 2 stayed Safe. Android on-device speech handled 12 clips and Vosk fallback handled 2. One genuine clip reached red with zero final segments because Stage 17 scored committed partial speech.

The earlier OnePlus replay of the same clips before Stage 17 reached red on 6 of 8 scams and 2 of 6 genuine calls. The runs used different phones, limiting direct comparison. Both scams the OnePlus missed after speech-recognition finalization failures reached red on the Redmi.

Genuine customer-care calls still often reach red with the on-device model. The opt-in cloud second opinion is the remaining option to reassess those warnings. The Redmi real speakerphone cellular call and the OnePlus Stage 18 retest remain pending before an Android release can be tagged.

Scorer freshness, typecheck, ESLint, debug APK build, release isolation, and 61 Android JVM tests across 9 suites passed. The full in-process Vitest run passed 824 of 827 tests. A targeted rerun passed all 5 tests in the three affected suites after updating the dialog assertion and running without concurrent builds. PowerShell parsed all device scripts. Simulated ADB checks covered a permission grant, an unbound-service toggle that preserved other services, speech preflight, and reporting fresh state after a reset.

GPT-6 used the workspace tools, `AGENTS.md`, the Android check and evidence skills, Gradle, and ADB for the initial Stage 18 work. Reasoning effort was unavailable. The redacted pack contained 97 session records at that point. GPT-6 used `AGENTS.md`, the evidence skill, workspace tools, Git and GitHub CLI to record the reviewer’s Redmi follow-up. Reasoning effort was unavailable for the follow-up.

## Stage 19 website message checks

The Try it box uses the shared scorer for both the approved on-device model and the TF-IDF fallback. Stage 19 adds a financial-action link rule and broadens written rules for parcel holds and reroutes, service cutoff, payment approval to receive money, mistaken transfers, gift-card codes, diverted invoice payments, advance fees, task earnings, investment pitches and loan offers. Written cue changes apply to single-text scoring. A standalone link stays below red, and a self-contained bank notice can suppress a model red alert. Requests for the code, a supplied callback or a link still count as evidence. [Scorer](../../src/detect/score.ts) · [Rules](../../src/detect/rules.ts) · [Training](../../training/README.md#stage-19-message-fallback)

| Reviewer set | Scoring path | Main red / Careful / Safe | Stage 19 red / Careful / Safe |
| --- | --- | ---: | ---: |
| 50 scams | Approved on-device model | 46 / 3 / 1 | 50 / 0 / 0 |
| 50 scams | TF-IDF fallback | 18 / 15 / 17 | 43 / 7 / 0 |
| 10 genuine | Approved on-device model | 1 / 2 / 7 | 0 / 3 / 7 |
| 10 genuine | TF-IDF fallback | 0 / 0 / 10 | 0 / 0 / 10 |

The comparison used main at `29b6dd5`. The reviewer messages served as diagnostics and stay outside the repository. The fallback refit used 24 new synthetic training examples and regenerated 18 parity cases.

| Fixed text gate | Main scam red | Stage 19 scam red | Main genuine red | Stage 19 genuine red |
| --- | ---: | ---: | ---: | ---: |
| Primary | 65/65 | 65/65 | 0/65 | 0/65 |
| Paraphrase | 33/33 | 33/33 | 0/33 | 0/33 |
| Stage 10 probe | 12/12 | 12/12 | 0/12 | 0/12 |
| Stage 10 follow-up | 9/9 | 9/9 | 0/12 | 0/12 |
| Stage 10 second probe | 12/12 | 12/12 | 0/12 | 0/12 |
| Stage 12 message probe | 36/36 | 36/36 | 0/30 | 0/30 |

The fixed gates passed with rules alone and with the TF-IDF fallback. The approved model matched main across all six fixed sets, including 36/36 scam reds and 3/30 genuine reds on the Stage 12 message probe.

| Noisy-ASR scoring path | Scam red, main → Stage 19 | Scam Careful or above, main → Stage 19 | Genuine red, main → Stage 19 |
| --- | ---: | ---: | ---: |
| Approved on-device model | 34/45 → 34/45 | 42/45 → 42/45 | 0/45 → 0/45 |
| TF-IDF fallback | 6/45 → 6/45 | 11/45 → 11/45 | 0/45 → 0/45 |

| Real-call caption replay | Scam red, main → Stage 19 | Genuine red, main → Stage 19 |
| --- | ---: | ---: |
| realworld-dev2 | 21/23 → 21/23 | 9/14 → 9/14 |
| realworld-dev3 | 17/23 → 17/23 | 8/16 → 8/16 |
| realworld-new | 7/8 → 7/8 | 3/5 → 3/5 |
| realworld-old | 5/5 → 5/5 | 1/1 → 1/1 |

Typecheck, lint, and Android scorer regeneration and freshness passed. The final in-process Vitest run passed 871 tests across 33 files, including shared scorer parity. A separate check matched 54 Stage 19 scoring decisions between web and the packaged Android scorer. The live rule results matched main on 3,647 caption windows. Android JVM passed 61 tests across 9 suites.

The test-mode web build passed. The Playwright smoke was blocked by a local `spawn EPERM` error. The direct Chromium retry could not reach the debugging endpoint.

GPT-6 used Codex workspace tools, `AGENTS.md`, the CallGuard rule and evidence skills, Git, Vitest, and Gradle. Reasoning effort was unavailable. The redacted session pack covered 101 sessions and its credential-pattern scan found zero matches. No screenshots were captured.

### Fresh sealed result for the Stage 19 policy

On 2026-12-05, the reviewer scored Hindi YouTube auto-captions from 15 unseen public call recordings with one pass of `scripts/eval-captions.mjs` on main at `52f1fb0`. The `src/detect` policy had stayed the same since Stage 19. The reviewer excluded every video ID from earlier candidate lists and found zero duplicate texts against all earlier development and sealed caption sets. The captions stay outside the repository. Set SHA-256 (of the sorted per-file hashes) is `c4bb5c4a45a4870d66c212eb78571b5660bf043d6d2b1bf8bfc57e29fee6def4`. [Caption evaluator](../../scripts/eval-captions.mjs)

| Sealed evaluation | Scam red (target ≥90%) | Genuine red (target ≤10%) |
| --- | ---: | ---: |
| Fresh real-call set 4 | 8/9 (88.9%) | 5/6 (83.3%) |
| Earlier recorded beta | 44/54 (81.5%) | 11/54 (20.4%) |

Both results missed both targets. The remaining genuine call in set 4 reached Careful. This small sample had mostly loan-recovery and delivery calls among the six genuine calls. [Frozen beta evidence](#stage-13-decision)

## Stage 20 judge demo and Codex plugin

- **Judge materials.** The README leads with the pitch, a one-minute walkthrough, evaluation results and Codex evidence. The submission guide includes all 23 merged PRs through #24 and the Vercel app, which returned HTTP 200. The Android tag and APK await the owner's real speakerphone cellular call. [Project README](../../README.md) · [Submission guide](../submission.md)
- **Demo.** With development dependencies and `npx playwright install chromium` in place, `npm run demo:record` builds the optimized local demo variant, starts Vite preview, and walks a Pixel 7 viewport through the Hindi call warning and two English message checks. It uses scripted text and an in-memory clipboard fixture. Playwright records WebM, and `gifenc` and `pngjs` turn screenshots into a timed GIF. The script checks the verdicts, reasons, 1930 link, walkthrough time and both file-size limits. [Recorder](../../scripts/record-demo.mjs)
- **Recorded media.** The WebM is 6,311,215 bytes and 89.08 s. The README GIF is 384,768 bytes, 480 px wide and 82.51 s per loop. Chromium playback verified the Hindi red warning, the scam parcel message with payment and link reasons, and the safe bank notice in both files. [WebM](video/callguard-demo.webm) · [GIF](img/callguard-demo.gif)
- **OPPO clean install.** On 2026-12-05, the reviewer clean-installed the merged-main debug APK (51,041,472 bytes) on an OPPO CPH2357 running ColorOS, Android 14 (API 34). First launch showed the setup checklist. The reviewer selected Hindi and used the single setup button to move microphone, accessibility, Hindi speech and the AI model from Needed to Done. Accessibility returned to CallGuard automatically. The system offered the Android Hindi offline pack (61 MB), then the Vosk backup downloaded with live percentage progress.
- **OPPO speaker test.** The built-in speaker test reached Scam likely (86, `illegal-parcel-claim`) 7.4 s after it started, using Android on-device Hindi speech. At media volume 2/16 it heard too little and stayed Safe. The setup card tells users to raise media volume. ColorOS blocks screenshots and `screenrecord` while the CallGuard overlay or microphone is active, so the reviewer recorded 0 images.
- **Verification.** `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` passed. Vitest passed all 871 tests in 33 files. The production build generated 17 PWA precache entries. The live scorer went Safe → Careful → Scam likely across the three scripted lines. The courier message reached Scam likely with fee and link reasons, and the bank notice stayed Safe.
- **Codex.** Codex used `AGENTS.md`, the OpenAI docs, skill-creator and CallGuard evidence and release skills, workspace tools, Playwright, GitHub CLI and Codex CLI plugin commands. The earlier Stage 20 session recorded GPT-6. Reasoning effort was unavailable. This stage used 0 sub-agents.
- **Session pack.** The redacted export outside the repository covered 104 sessions with 0 unreadable rollouts and 0 credential-pattern matches. The session index and JSON manifest were verified. Manual review is pending before sharing.

### Install the CallGuard Codex plugin

Run the commands from a CallGuard checkout. Each plugin skill opens the corresponding `.agents/skills/callguard-*` workflow in that checkout. The catalog uses the Codex repository marketplace location. [Marketplace file](../../.agents/plugins/marketplace.json) · [Plugin manifest](../../plugins/callguard/.codex-plugin/plugin.json) · [Codex marketplace format](https://developers.openai.com/plugins/build/plugins#marketplace-metadata)

```sh
codex plugin marketplace add .
codex plugin list --marketplace callguard-dev --available --json
codex plugin add callguard@callguard-dev
codex plugin list --marketplace callguard-dev
```

Codex CLI 0.172.0 identified `.agents/plugins/marketplace.json` and showed `callguard@callguard-dev` version `1.0.0` as `installed, enabled`. The install cache contained all four `SKILL.md` files.

## Stage 21 website refresh

Stage 21 started from clean `main` at `52f1fb0`. The landing page pairs a marigold-to-peacock hero with the interactive phone, 14 px cards and buttons, and peacock, marigold and lotus sections. The silent, portrait walkthrough sits immediately below the hero. A phone-frame player stands about 610 px tall beside three highlights on desktop and fills its column on mobile. The player uses a poster from the recording, native inline controls, deferred loading and a localized written walkthrough. Four illustrated steps appear in one desktop row, two tablet columns and one mobile column. The three privacy promises share a left edge and use peacock check icons. The 1930 band and footer use dark peacock with white text. [Landing layout](../../src/components/home.tsx) · [Styles](../../src/components/landing.css)

The site self-hosts Anek Latin and Anek Devanagari 700 for headings and Mukta 400 and 700 for body text and controls. It ships six WOFF2 files with `font-display: swap`. All three fonts are by Ek Type under SIL Open Font License 1.1. [Font notices](../../THIRD_PARTY_NOTICES.md) · [Font declarations](../../src/index.css)

| Foreground | White | Cream | Marigold 100 | Marigold 200 | Peacock 100 | Lotus 100 | Hero cream | Desktop hero glow |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Ink `#13294B` | 14.52 | 14.27 | 11.74 | 10.86 | 11.53 | 11.14 | 13.12 | 9.57 |
| Muted ink `#304D62` | 8.88 | 8.73 | 7.19 | 6.65 | 7.06 | 6.82 | 8.03 | 5.86 |
| Links and focus `#095872` | 7.92 | 7.79 | 6.41 | 5.93 | 6.29 | 6.08 | 7.16 | 5.22 |

Ratios use WCAG relative luminance. The surfaces are white `#FFFFFF`, cream `#FFFDF7`, marigold `#FFE5A3` and `#FFDB82`, peacock `#C2EDF1`, lotus `#F9D9E8`, hero cream `#FFF3D0` and the desktop hero glow `#FFCA58`. Text passes the 4.5:1 AA threshold across the light bands and hero. The white labels on the primary button, its hover state and the 1930 band measure 5.36:1 on `#0E7490` and 7.92:1 on `#095872`. The white footer links reach 12.41:1 on `#06394A`. Risk colors on white remain 8.64:1 (Safe), 8.28:1 (Careful) and 10.65:1 (Scam likely). The red warning uses the same 10.65:1 pairing with white text.

The production precache grew from 17 entries and 1,138.76 KiB to 20 entries and 1,304.08 KiB. Workbox precaches the six font subsets and the 25,786-byte poster. Both videos load on playback. The refreshed 85-second demo is 6,918,152 bytes in WebM and 2,263,050 bytes in MP4. The README GIF is 382,981 bytes. Chromium created the MP4 and played and sought in both formats. [PWA configuration](../../vite.config.ts) · [Recorder](../../scripts/record-demo.mjs)

| Capture | Before | After |
| --- | --- | --- |
| Desktop full page | [Before](img/stage-21-before-desktop.png) | [After](img/stage-21-desktop.png) |
| Pixel 7 English first screen | [Before](img/stage-21-before-mobile.png) | [After](img/stage-21-mobile.png) |
| Pixel 7 Hindi first screen | [Before](img/stage-21-before-mobile-hi.png) | [After](img/stage-21-mobile-hi.png) |

Typecheck, lint and the production build passed, alongside 871 Vitest tests in 33 files and 78 Playwright checks across desktop and Pixel 7. Playwright reported 12 configured skips, including the optional training-export parity checks. The browser checks covered axe, the offline shell, local fonts and deferred video requests. The screenshot suite refreshed the checked-in captures in 28 passes with 14 viewport-specific skips. The desktop and both mobile captures measured 24 px body text and visible buttons at least 56 px tall.

The recorded sealed CallGuard beta reached 44/54 red scam calls (81.5%) and 11/54 red genuine calls (20.4%). These missed the respective targets of at least 90% and at most 10%. Stage 21 changes the website presentation and demo media. [Frozen beta evidence](#stage-13-decision)

Codex used GPT-6.2 Sol at medium reasoning effort, workspace tools, `AGENTS.md` and the CallGuard evidence and release skills. The regenerated redacted pack outside the repo covers 110 matching sessions, including 11 since 2026-12-04 UTC.

## Real speakerphone call check

2026-12-05 · Merged-main `2bfe01e` debug APK · 51,041,472 bytes.

| Device | Test conditions | Result |
| --- | --- | --- |
| OnePlus CPH2707, Android 16 | Hindi selected. Cellular call answered on speakerphone. Guard tapped. Android on-device Hindi speech. | Safe for about 50 s of ordinary family conversation with 12 final segments heard. The synthetic digital-arrest script reached Careful (50, `legal-threat`) at 55 s after the Guard tap, then Scam likely (75, `digital-arrest`) with a full-screen red warning 3.1 s later. Audio chunk to alert took 411 ms. The first 60 s contained 161 partials and 12 final segments. |
| OPPO CPH2357, ColorOS, Android 14 | Setup and built-in speaker test passed. In the cellular test, speaker routing was active and call volume was at maximum as the caller read the script. | Built-in speaker test reached red in 7.4 s. In-call `VOICE_RECOGNITION` peaked at about 1,950 of 32,767 and recognized almost no words. Guard stopped after 60 s of silence in both attempts. In-call audio processing appears to filter the far-end voice. Testing other sources would require a privacy review. |

- **Release check.** Android CI passed on `2bfe01e`. Stage 19 refit the TF-IDF model used by the Android live-call fallback. The reviewer completed the fresh sealed evaluation for that policy before tagging. The policy reached red on 8/9 scam and 5/6 genuine calls, missing the targets of at least 90% scam red and at most 10% genuine red. [Fresh sealed result](#fresh-sealed-result-for-the-stage-19-policy) · [Sealed evaluation requirements](../../AGENTS.md#testing-required) · [Android 0.1.0 release](https://github.com/Farazuddin178/callguard/releases/tag/android-v0.1.0)
- **Device coverage.** These cellular checks cover Hindi platform recognition, warning timing and the OPPO capture limit. The current APK still needs real-call verification of Vosk fallback and mixed-language recognition. [Android checklist](../../android/README.md#verify-on-the-oneplus)
- **Codex and evidence.** GPT-6 used Git, GitHub CLI, `AGENTS.md` and `callguard-release`. 0 new screenshots.

## Stage 22 · Website notice scoring

Stage 22 started from clean main at `b28e08e`. Codex used the CallGuard rule and evidence skills, the repository instructions, and local npm, Android JVM and browser checks. The session did not expose the exact model or reasoning effort. There are no Stage 22 screenshots or device call runs.

- `legal-threat` now distinguishes registration for routine auto-debit or EMI payments from filing a case. `service-shutoff` distinguishes completed changes requested by the customer from an impending cutoff. Written code notices also recognize a privacy warning that refers back to an issued code after its validity sentence. [Rules](../../src/detect/rules.ts)
- Single-text scoring looks for completed events, informational or protective language, references and masked endings. Links, numbers, disclosure or payment requests, install or screen-sharing instructions, and threats or penalties block protection. If the model alone would raise the verdict, the scorer caps it at 29 and explains the change in English or Hindi. [Scorer](../../src/detect/score.ts) · [Try it](../../src/components/try-it.tsx)
- The regression corpus contains 10 synthetic genuine notices and 10 paired variants across English, Devanagari Hindi and romanised Hindi. The learned exports were kept frozen to isolate the scorer change from live model behavior. The held-out message files stayed outside the repository, and their contents were used for evaluation only. [Synthetic notices](../../data/stage22-notices.jsonl)

### Held-out website messages

Counts are Safe / Careful / red. Owner6 includes the neutral baseline.

| Set | Approved model before → after | TF-IDF fallback before → after |
| --- | --- | --- |
| Owner6 + neutral | 4 / 2 / 1 → 7 / 0 / 0 | 7 / 0 / 0 → 7 / 0 / 0 |
| Extra10 | 4 / 3 / 3 → 10 / 0 / 0 | 8 / 2 / 0 → 10 / 0 / 0 |
| Genuine10 | 7 / 3 / 0 → 9 / 1 / 0 | 10 / 0 / 0 → 10 / 0 / 0 |
| Scam50 | 0 / 0 / 50 → 0 / 0 / 50 | 0 / 7 / 43 → 0 / 7 / 43 |

### Evaluation gates

Each cell shows scam reds and genuine reds. All values matched main. The noisy-ASR criterion is at least 90% scam recall at Careful or above, with no more than 10% genuine reds.

| Set | Rules + TF-IDF | Rules + approved E5 |
| --- | --- | --- |
| Primary | 65/65, 0/65 | 65/65, 3/65 |
| Paraphrase | 33/33, 0/33 | 33/33, 1/33 |
| Stage 10 probe | 12/12, 0/12 | 12/12, 0/12 |
| Stage 10 follow-up | 9/9, 0/12 | 9/9, 0/12 |
| Stage 10 second probe | 12/12, 0/12 | 12/12, 0/12 |
| Stage 12 messages | 36/36, 0/30 | 36/36, 3/30 |
| Noisy ASR | 6/45, 0/45 | 34/45, 0/45 |

Noisy ASR reached Careful or above on 42/45 scams with E5 and 11/45 with TF-IDF. Both results matched main. The approved model scored the 10 paired synthetic scams red and all 10 genuine examples Safe. [Vitest gates](../../tests/eval.test.ts) · [Caption replay](../../scripts/eval-captions.mjs)

### Live-call caption replay

All four replay summaries matched main across 95 calls.

| Caption set | Scam reds, before and after | Genuine reds, before and after |
| --- | ---: | ---: |
| realworld-dev2 | 21/23 | 9/14 |
| realworld-dev3 | 17/23 | 8/16 |
| realworld-new | 7/8 | 3/5 |
| realworld-old | 5/5 | 1/1 |

Total red results were 50/59 scam and 21/36 genuine in both runs.

Verification passed for typecheck, lint, the Android generated-asset check, 908 Vitest tests across 33 files (including scorer parity), 61 Android JVM tests, four Chromium desktop and mobile smoke cases, and the production web build.
