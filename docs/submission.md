# CallGuard challenge submission

Submit one entry to the GeeksforGeeks × OpenAI Build with Codex challenge by **29 December 2026**. CallGuard is a solo project built with Codex. The owner supplies the workshop details, verifies the release and submits the entry.

## Form fields

| Field | Value |
| --- | --- |
| Name | [Owner's full name] |
| Registered email | [Email used for workshop registration] |
| Workshop date | [Date of the workshop attended] |
| Project title | CallGuard |
| Public GitHub repository | [Farazuddin178/callguard](https://github.com/Farazuddin178/callguard) |
| Codex evidence pack | [Owner's read-only Google Drive link to the reviewed ZIP]. See [generation and sharing instructions](evidence/README.md#generate-the-codex-session-pack). |
| Live URL or runnable release | [CallGuard on Vercel](https://callguard-six.vercel.app). The [Android APK for `android-v0.1.0`](https://github.com/Farazuddin178/callguard/releases/tag/android-v0.1.0) is pending the owner's real-call check and release. |

## AI SDLC coverage

| Stage | Evidence |
| --- | --- |
| Requirements and research | The problem, audience, advisory research, misuse risks and device constraints. [Understand](understand.md), [project requirements](../AGENTS.md) |
| Design and architecture | Elderly-friendly interaction design and the web and Android speech and scoring paths. [Design notes](design.md), [architecture diagram](architecture.md) |
| Plan | Delivery stages, acceptance criteria and verification assignments. [Plan](plan.md) |
| Development | Nine merged pull requests on the owner's repository. See the list below. |
| Testing | Multilingual rule hits and near misses, Python/browser parity, and a Playwright smoke test that drives a mock live call to the red alert. The Android JVM suite covers capture state, recognition fallback and scoring integration. Stage 8 recorded 30 direct JVM tests passing and 184 web/Android scorer parity cases. [Rule tests](../tests/rules.test.ts), [classifier tests](../tests/model.test.ts), [Playwright guard smoke](../tests/e2e/guard.spec.ts), [Android JVM tests](../android/app/src/test/java/org/callguard/android), [scorer parity](../tests/android-detect.test.ts) |
| Detector evaluation | The combined scorer must reach at least 90% recall and at most 10% false positives on every held-out set at the red alert threshold of 70. The Stage 12b evaluation keeps English, Devanagari Hindi and romanised Hindi across the primary, paraphrase, Stage 10 and Stage 12 sets. These results measure synthetic text. [Evaluation gates and per-category reporting](../tests/eval.test.ts), [recorded results](evidence/README.md#stage-12b-telugu-dropped) |
| Device testing | A real OnePlus speakerphone call verified unsilenced native microphone capture. The initial APK and dual-Vosk runs demonstrated capture and revealed missed Hindi warnings. The owner still needs to validate the final on-device recognizer, Vosk fallback, mixed-language warning and latency before tagging the APK. [Stage 8 device evidence](evidence/README.md#stage-8-native-android), [Android checklist](../android/README.md#verify-on-the-oneplus) |
| Review | The owner requested `@codex review` on PR #4. `codex review --uncommitted` reported the Stage 8 findings and the evidence records their fixes. [PR #4 request](https://github.com/Farazuddin178/callguard/pull/4#issuecomment-7227946509), [Stage 8 review](evidence/README.md#codex-review-of-stage-8), [detector review rounds](evidence/README.md#review) |
| Docs | The project overview, setup, known limitations, privacy rules, reviewer demo and stage records. [README](../README.md), [privacy notice](../PRIVACY.md), [demo script](evidence/demo-script.md), [evidence index](evidence/README.md) |
| Ship | Vercel serves the PWA. The recorded production smoke checked privacy headers and exercised the English demo through the red alert. The APK release awaits device verification. [Live site](https://callguard-six.vercel.app), [web shipping evidence](evidence/README.md#ship), [Android APK steps](../android/README.md#release-apks) |
| Automate | CI checks web and Android changes, PRs receive the detector evaluation table, the nightly workflow checks the live site, and the `android-v*` workflow builds and attaches the APK. [CI](../.github/workflows/ci.yml), [PR evaluation comment](../.github/workflows/eval-comment.yml), [nightly live check](../.github/workflows/nightly.yml), [Android release](../.github/workflows/android-release.yml) |

### Merged pull requests

1. [PR #1](https://github.com/Farazuddin178/callguard/pull/1) generalized scam detection across languages and scripts after two detector review rounds.
2. [PR #2](https://github.com/Farazuddin178/callguard/pull/2) added the guard flow, on-device speech recognition, localized screens, spoken warnings and a scripted demo.
3. [PR #3](https://github.com/Farazuddin178/callguard/pull/3) added the on-device classifier and the Understand and Plan write-ups.
4. [PR #4](https://github.com/Farazuddin178/callguard/pull/4) added the landing page, interactive text check and local voice clip verdicts.
5. [PR #5](https://github.com/Farazuddin178/callguard/pull/5) documented and shipped the web app and added scheduled production checks.
6. [PR #6](https://github.com/Farazuddin178/callguard/pull/6) redesigned the landing page and added the illustrated usage guide.
7. [PR #7](https://github.com/Farazuddin178/callguard/pull/7) improved Android browser live listening, speech engine status and Indic phonetic matching.
8. [PR #8](https://github.com/Farazuddin178/callguard/pull/8) expanded message scam detection, improved the mobile checker and fixed local voice selection.
9. [PR #9](https://github.com/Farazuddin178/callguard/pull/9) added the native Android speakerphone guard, shared detector and APK workflows.

## Codex capabilities

| Capability | Status and evidence |
| --- | --- |
| CLI `codex exec` | Used. The build and review records name the command, and CallGuard rollout metadata records the `exec` source. [Build evidence](evidence/README.md#build) |
| CLI `codex exec resume` | Planned. A command invocation is still unverified in the available evidence. |
| CLI `codex review` | Used. Stage 8 captured `codex review --uncommitted` findings, fixes and verification. [Review record](evidence/README.md#codex-review-of-stage-8) |
| `AGENTS.md` | Used throughout development to guide privacy requirements, test gates and evidence conventions. [Project instructions](../AGENTS.md), [stage evidence](evidence/README.md) |
| Skills | Used. The stage records identify skill-creator and Sites for earlier work and `callguard-rule` for detector changes. Use of the new `callguard-android-check`, `callguard-evidence` and `callguard-release` skills is planned. [Automation evidence](evidence/README.md#automate), [Stage 5](evidence/README.md#stage-5-landing-and-picture-guide), [Stage 7](evidence/README.md#stage-7-message-detection-and-mobile-layout), [project skills](../AGENTS.md#skills) |
| GitHub Actions | Used for project verification and reporting, including CI and PR evaluation comments. [Recorded CI](evidence/README.md#test), [workflows](../.github/workflows) |
| `@codex review` | Requested on PR #4. [Owner request](https://github.com/Farazuddin178/callguard/pull/4#issuecomment-7227946509) |
| Plugins and MCP tools | Used. The 27 November CallGuard rollout records Vercel MCP documentation searches. The owner adds the generated read-only Drive evidence link to the form. |
| Sub-agents | Used in Stage 9. `collaboration.spawn_agent` delegated the rollout fixture and tests, the submission evidence audit, and the architecture diagram. [Stage evidence](evidence/README.md#stage-9-submission-readiness) |

## Workshop checkpoints

| Checkpoint | Artifact |
| --- | --- |
| 1. Explain the project | The 30-second walkthrough and the problem, audience and call scenario. [README demo](../README.md#try-it-in-30-seconds), [Understand](understand.md) |
| 2. One-picture architecture | One diagram covers both platforms and their on-device privacy boundaries. [Architecture](architecture.md) |
| 3. Characterization tests before fixes | The initial detector corpus was committed before the rule engine. The second review added paraphrases in `4486816` before the relayed-warning fix in `647c098`. The final Stage 7 review also preserves the original scores alongside the results after fixes. [Initial corpus commit](https://github.com/Farazuddin178/callguard/commit/fdabd48), [second review PR](https://github.com/Farazuddin178/callguard/pull/1), [Stage 7 before and after](evidence/README.md#stage-7-final-review) |
| 4. Smallest fix and `/review` | One focused fix scoped the three-second exact-zero microphone cutoff to Android after `codex review --uncommitted` identified the behavior on other browsers. A regression test verifies that the worklet keeps running on other platforms. Interactive `/review` is planned. [Review and fix](evidence/README.md#codex-review-of-stage-8), [regression tests](../tests/silent-mic.test.ts) |
| 5. PR on the owner's repository | The project merged nine PRs on the owner's repository, including the native Android implementation. [Owner repository](https://github.com/Farazuddin178/callguard), [PR #9](https://github.com/Farazuddin178/callguard/pull/9) |

## Innovativeness

CallGuard helps elderly users recognize scam tactics while a call is underway. Large controls and spoken warnings support Hindi and English. The detector also recognizes romanised Hindi and Hinglish. After the initial model downloads, speech recognition and scoring run offline. Audio and transcripts stay in memory on the device. The rules and lightweight classifier share one scorer across web and Android, and each red warning names the rule that triggered it. [Privacy](../PRIVACY.md), [rules](../src/detect/rules.ts), [scorer](../src/detect/score.ts)

On the tested OnePlus, Chrome received zero samples during a real cellular call. The native accessibility-service path picked up the remote speaker's voice through the speakerphone when the owner stayed quiet. The owner’s final recognition and warning-latency checks are pending. [Real-call capture evidence](evidence/README.md#stage-8-native-android)
