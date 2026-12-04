# CallGuard

CallGuard helps older adults in India spot scam calls and messages, with Hindi and English warnings and private, on-device checks by default.

![CallGuard's Hindi hang-up warning and English scam and genuine message checks](docs/evidence/img/callguard-demo.gif)

[Watch the demo on the CallGuard website](https://callguard-six.vercel.app/#demo-video-title) · [Download the WebM demo](docs/evidence/video/callguard-demo.webm)

## Why it matters

Scammers impersonate officials and pressure people to stay on the phone or transfer money. India reported 1,23,672 digital-arrest and related cybercrime incidents in 2024, with ₹1,935.51 crore lost. CallGuard gives people a reason to pause or hang up during the call. [I4C advisory](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2020570&lang=2&reg=48) · [Parliamentary figures](https://sansad.in/getFile/annex/267/AU1505_YvQaNC.pdf?source=pqars)

## Try it in 1 minute

[Live web app](https://callguard-six.vercel.app) · [Android APK releases](https://github.com/Farazuddin178/callguard/releases?q=android-v)

1. Open the site and pick **English** or **हिन्दी**.
2. Tap **Try a scam call**, then **Guard this call** on the practice phone. Watch for the red warning, its reasons and the **1930** helpline.
3. Open **Try it yourself** and paste a suspicious message to see its risk and the reasons behind it.

## How it works

- Put a real call on speaker and tap **Guard this call**. Use the Android app on the same phone or open the web app on a second device to listen nearby.
- Speech turns into text on the device. CallGuard shows when the microphone is on and can speak the warning aloud.
- Scam rules and an on-device AI model look for tactics such as fake arrests, payment pressure and requests for secret codes.
- Detection covers English, Devanagari Hindi, romanised Hindi and mixed Hindi–English (Hinglish).
- Call audio stays on the device, and the session clears when listening stops. Only an explicitly enabled cloud second opinion can send redacted text.

## Built with Codex

**AI assistance:** Codex wrote all of the code, tests, commits and pull requests. Another AI assistant was used to help write prompts for Codex.

| Feature | Where it helped |
| --- | --- |
| `AGENTS.md` | Privacy rules, test gates and project conventions. [Project instructions](AGENTS.md) |
| Four project skills | [`callguard-rule`](.agents/skills/callguard-rule/SKILL.md), [`callguard-android-check`](.agents/skills/callguard-android-check/SKILL.md), [`callguard-evidence`](.agents/skills/callguard-evidence/SKILL.md) and [`callguard-release`](.agents/skills/callguard-release/SKILL.md) cover detection changes, device checks, evidence and releases. |
| CallGuard plugin | From the checkout, run `codex plugin marketplace add .`, `codex plugin add callguard@callguard-dev`, then `codex plugin list --marketplace callguard-dev`. [Install and verification](docs/evidence/README.md#install-the-callguard-codex-plugin) |
| `@codex review` | Requested on a pull request. [PR #4](https://github.com/Farazuddin178/callguard/pull/4#issuecomment-7227946509) |
| GitHub Actions | CI, evaluation comments on PRs, nightly checks and tagged Android builds. [Workflows](.github/workflows) |
| Sub-agents | Session records show independent test design, the submission audit and architecture work. [Submission work](docs/evidence/README.md#stage-9-submission-readiness) · [Independent message tests](docs/evidence/README.md#stage-12-message-style-scam-coverage) |
| Models | GPT-6 and `gpt-6.2-sol`. [SDLC and session evidence](docs/evidence/README.md) |

## Results

- Fixed text gates · 6/6 passed · 167/167 scam warnings · 0/164 genuine red alerts (rules and fallback)
- Noisy speech windows · 42/45 scams rated Careful or higher · 0/45 genuine red alerts (on-device AI)
- Reviewer messages · 50/50 scam warnings · 0/10 genuine red alerts (on-device AI)
- Redmi speaker replay · 8/8 scam warnings · 44 s median · 3/6 genuine red alerts
- OnePlus CPH2707 real speakerphone call · Safe during about 50 s of ordinary conversation · Careful at 55 s · red 3.1 s later · 411 ms from audio chunk to alert. [Test conditions](docs/evidence/README.md#real-speakerphone-call-check)
- OPPO CPH2357 built-in speaker test · Hindi Scam likely in 7.4 s · score 86 · Android on-device speech. [Test conditions](docs/evidence/README.md#stage-20-judge-demo-and-codex-plugin)
- Sealed call test · 8/9 scam warnings (target ≥9/9) · 5/6 genuine red alerts (target ≤0/6)

[Full results and test conditions](docs/evidence/README.md#stage-19-website-message-checks)

## Native Android

Android silences Chrome’s microphone during a cellular call on the same device. The Kotlin app uses an explicitly enabled accessibility service and `VOICE_RECOGNITION` microphone input to hear the speakerphone on supported devices. On Android 13 or later, CallGuard can feed that audio to the phone’s on-device speech service when the selected model is installed. Recognition stays on the phone. Download models in setup and keep Vosk models as an offline backup. During a call, turn on the speaker and tap **Guard this call**. The listening pill names the engine and active languages and previews a few words until capture stops. [Build, install and verify on a phone](android/README.md) · [Android privacy](PRIVACY.md#android) · [Reviewer device evidence](docs/evidence/README.md#stage-8-native-android)

The debug APK can play local public recordings through the phone speaker and measure the microphone-to-warning path. The reviewer script collects timing, risk scores and recognition counts in a local CSV. [Acoustic evaluation instructions](android/README.md#acoustic-evaluation-with-public-recordings)

On the OPPO CPH2357 (ColorOS, Android 14), Guard stopped twice after 60 s of silence on cellular speakerphone calls. In-call audio processing appears to filter the far-end voice from `VOICE_RECOGNITION` even at maximum call volume. Testing other audio sources would require a privacy review. [Device measurements](docs/evidence/README.md#real-speakerphone-call-check)

### First run on a new phone

Choose the call language in **CallGuard setup**, then tap **Get CallGuard ready** for each step. Allow microphone access and turn on CallGuard in Android Accessibility. If the checklist says the service is disconnected, open Accessibility and turn CallGuard off and back on.

If Android speech is missing, setup requests it when available and also downloads verified Vosk speech for your language (about 36 MB for Indian English or 42 MB for Hindi). The first usable model completes the speech step. The on-device AI model is a separate download of about 40 MB. Guard can use offline rules while it downloads. To add Indian English recognition alongside Hindi, select English, download its Vosk backup from the checklist, then switch back to Hindi.

Model downloads contain no call data. CallGuard listens only when you tap **Guard this call** or **Test it**, shows when the microphone is on, and clears session audio and text when listening stops. Audio stays on the phone. Text stays there too unless you explicitly opt in to a cloud second opinion with redacted text.

## Try it in 30 seconds

1. Open CallGuard and choose English or हिन्दी.
2. Tap **Try a scam call**, then **Guard this call** on the practice phone. The words appear as the risk meter changes. Tap **Hang up** when it turns red. Choose **Real bank call** and tap **Answer** to see the same meter stay safe.
3. Open **How to use CallGuard** for the eight-picture guide. Use Back and Next, swipe, or press the arrow keys. **Read this step aloud** uses a matching installed voice. **Print this guide** puts all eight steps on one A4 sheet.

## Screenshots

The Stage 5 evidence includes wide desktop hero views, the mobile picture guide and the newest available capture of each localized screen. The screenshot suite also checks the first screen at 412 × 915. [Stage 5 evidence](docs/evidence/README.md#stage-5-landing-and-picture-guide)

The Stage 4 captures below document the published design before Stage 5.

| Language | Landing | Clip checker | Listening | Red alert |
| --- | --- | --- | --- | --- |
| English | [Landing](docs/evidence/img/stage-4a-landing-en-mobile-chromium.png) | [Clip checker](docs/evidence/img/stage-4a-clip-en-mobile-chromium.png) | [Listening](docs/evidence/img/stage-4b-listening-en-mobile-chromium.png) | [Red alert](docs/evidence/img/stage-4b-alert-en-mobile-chromium.png) |
| Hindi | [Landing](docs/evidence/img/stage-4a-landing-hi-mobile-chromium.png) | [Clip checker](docs/evidence/img/stage-4a-clip-hi-mobile-chromium.png) | [Listening](docs/evidence/img/stage-4b-listening-hi-mobile-chromium.png) | [Red alert](docs/evidence/img/stage-4b-alert-hi-mobile-chromium.png) |

<p>
  <img src="docs/evidence/img/stage-4a-clip-en-chromium.png" alt="English clip checker with a detected scam" width="260">
  <img src="docs/evidence/img/stage-4a-clip-hi-chromium.png" alt="Hindi clip checker with highlighted phrases" width="260">
</p>

The Stage 4b reviewer ran a clean `npm ci` outside the sandbox. Lint and typecheck passed, all 281 Vitest tests passed, and the production build passed (precache 21 entries, 1089.77 KiB). `npm audit --omit=dev --audit-level=high` found 0 vulnerabilities. Playwright end-to-end tests passed 42/42 on desktop and Pixel 7, including axe WCAG 2.1 AA and offline PWA coverage. The screenshot configuration passed 9/9 and produced the six reviewed Stage 4b mobile Chromium PNGs (200-290 KB each). The live smoke test (`playwright.live.config.ts`) against [CallGuard on Vercel](https://callguard-six.vercel.app) passed the privacy-header checks and confirmed that the English demo reaches the red alert.

Run `npm run screenshots` to capture the Stage 5 images. The listening and alert captures use a scripted speech source and simulated microphone indicator.

## Technical architecture

```mermaid
flowchart TB
    subgraph Web["Web PWA · on device · call audio and text stay here"]
        direction TB
        webTap["Tap Guard this call"] --> webMic["Speakerphone microphone"]
        webMic --> worklet["AudioWorklet · resample and batch"]
        worklet --> whisper["Whisper worker · WebGPU or WASM"]
        whisper --> webDetect["Scam rules + local sentence encoder"]
        webDetect --> webScore["Risk score and rule reasons"]
        webScore --> webAlert["Red alert and local speech"]
    end
    subgraph Android["Android · on device · call audio and text stay here"]
        direction TB
        overlayTap["Tap Guard this call on accessibility overlay"] --> androidMic["Speakerphone microphone · VOICE_RECOGNITION · 16 kHz"]
        androidMic --> limiter["PCM limiter"]
        limiter --> deviceSpeech["On-device SpeechRecognizer via PCM pipe"]
        limiter --> vosk["Vosk fallback or English companion"]
        deviceSpeech --> detectJs["Shared detect.js · JavaScriptSandbox or network-blocked WebView"]
        vosk --> detectJs
        detectJs --> androidScore["Risk score and rule reasons"]
        androidScore --> androidAlert["Red overlay and offline Android TTS"]
    end
```

See the capture, recognition and scoring components for both paths. [Architecture](docs/architecture.md)

CallGuard transcribes and scores on your device by default. English uses four-second listening windows. Hindi sends a batch to its local recognizer after about eight seconds of voiced audio or after two seconds of silence following speech. The browser skips windows without sustained voice. If Whisper is busy, the next batch combines the waiting audio with up to half a second of overlap from the previous batch. The queue keeps the newest 24 seconds if the device falls that far behind.

The rules and the on-device sentence encoder score the rolling text window independently. CallGuard uses the higher score and strengthens it when the two agree on a tactic. Scores below 30 show **Safe**, 30–69 show **Be careful**, and 70 or more show **Scam likely**. The screen keeps the highest score. It shows the rules that fired, or the AI model’s top categories when no rules fired. The TF-IDF classifier supplies fallback scoring while the AI model is unavailable. [Scoring](src/detect/score.ts) · [Training and calibration](training/README.md)

Phones use the device processor (WebAssembly) for live calls and clip checks. The site enables up to four processing threads in browsers that support cross-origin isolation. On desktop, CallGuard may use the graphics processor first. If a batch contains unexpected writing systems or takes more than three times its audio duration, CallGuard retries that audio on the device processor. Open **Settings → Speech check** to see the current speech engine and whether it is keeping up. The timings and audio clear when you stop. [Stage 6 real-device finding](docs/evidence/README.md#stage-6-android-live-listening)

## Privacy

| AGENTS.md rule | What it means for you | Test coverage |
| --- | --- | --- |
| 1. User-started only | The microphone starts after an explicit tap to guard or start a speech check and browser permission. It stops on **Stop** or **I hung up**, after 60 seconds of silence, or when you leave or switch away from the page. | [Browser start, stop and sample tests](tests/e2e/guard.spec.ts) · [60-second timeout](tests/session.test.ts) |
| 2. Nothing leaves the device by default | Audio stays on the device. The optional OpenAI second opinion sends redacted text only with consent. CallGuard uses no analytics. | [Cloud tests](tests/cloud.test.ts) · [Outbound host policy](tests/hosting.test.ts) |
| 3. Nothing is stored | Audio, transcripts and cloud answers live in session memory. **Clear check** discards the clip check. Browser storage keeps the preferences described in the privacy notice. | [Session cleanup](tests/session.test.ts) · [Clip buffer wiping](tests/clip-audio.test.ts) · [Storage and logging checks](tests/privacy.test.ts) |
| 4. Always visible | The screen shows a microphone indicator while the microphone is active, including during the red alert. | [Indicator before, during and after guarding](tests/e2e/guard.spec.ts) |
| 5. Family alerts are opt-in and user-sent | Off by default. If enabled, **Tell my family** opens WhatsApp with a fixed one-line message. You press Send. The link contains no transcript or reasons. | [Default setting and fixed WhatsApp link](tests/e2e/guard.spec.ts) |
| 6. Cloud dependencies are labelled | The model download screen shows preparation. Settings names OpenAI and explains what the optional cloud feature sends. Transcription runs on the device, and spoken warnings use installed voices. | [On-demand runtime, consent and offline reuse](tests/e2e/guard.spec.ts) |

The app shell can open offline after its first visit and service worker activation. Whisper needs the installed speech files for the chosen language. The AI scam model is downloaded from the app’s own origin on first use and can then run from the browser cache. On Android, download it in setup when a verified model release is available. [Privacy notice](PRIVACY.md) · [Six project requirements](AGENTS.md#non-negotiable-privacy-rules)

### Optional cloud AI second opinion (OpenAI)

In Settings, turn on **Cloud AI second opinion (OpenAI)** and agree to the consent notice. While you guard a call, tap **Ask AI: is this a scam?** or let the app ask automatically after two finalized segments with a **Careful** decision. Both triggers share a 30-second cooldown, a five-request limit per call, and a requirement for new finalized text. Only up to 2,000 redacted characters from the last 60 seconds go through the proxy. The app shows when it is asking and shows and speaks the answer in your selected language when an installed voice is available.

A scam verdict with confidence of at least 0.85 raises a red warning. Genuine and unsure verdicts keep the current risk level. The app keeps guarding locally if it is offline or the cloud request fails or times out after eight seconds. Turn the setting off anytime. CallGuard keeps no transcript or answer logs. OpenAI API abuse-monitoring retention may apply. [Privacy notice](PRIVACY.md#cloud-ai-second-opinion-openai)

The Vercel Node function uses Fluid Compute and defaults to `gpt-5.4-mini`, which supports structured outputs. The Vercel Firewall SDK needs a configured firewall rule. The built-in fallback allows six requests per minute per IP with at least two seconds between requests in each warm instance. Counters expire in memory. The same-origin and app headers screen browser traffic. The Android app uses the production HTTPS endpoint. [OpenAI model reference](https://developers.openai.com/api/docs/models/gpt-5.4-mini) · [Vercel Firewall SDK](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting-sdk)

#### Owner setup

1. Create an OpenAI API key in a dedicated project with a monthly budget limit.
2. Run `vercel env add OPENAI_API_KEY production` and `vercel env add OPENAI_API_KEY preview`.
3. Optionally set `OPENAI_MODEL`.
4. Redeploy.

#### Reviewer evaluation

Run `node --experimental-strip-types --disable-warning=ExperimentalWarning scripts/eval-cloud.mjs --key-env OPENAI_API_KEY --set <jsonl>` with synthetic data. Rows can be labeled single texts or calls with `windows` containing `{ ms, text }` finalized segments. Call replay uses the live rules and TF-IDF fallback with the automatic trigger. The script calls OpenAI directly and prints aggregate recall, genuine red counts and rate, cloud call and error counts, median latency, and estimated total tokens. [Evaluator](scripts/eval-cloud.mjs)

## What it detects

Seventeen rules cover ten categories across English, Devanagari Hindi and romanised Hindi, including Hinglish. The rules also check mixed-script calls. For positive cues in Devanagari, the matcher folds similar sounds and allows one edit for cue words of three or more aksharas, or two edits from six. It can also recover a misplaced word boundary. Highlights use the original words.

1. Requests for OTPs, UPI PINs, CVVs, card numbers or passwords.
2. Impersonation of police, CBI, ED, customs, TRAI, courts or RBI.
3. Threats of arrest, a case or digital arrest. Claims that an account or netbanking is on hold, blocked or closing, paired with requests for PAN, KYC, other verification details or a sign-in.
4. Demands to stay on video or keep the call secret from family, a bank or someone else who could help.
5. Urgent deadlines and pressure to act immediately.
6. Requests to open a link, including links to verify, pay, claim a prize or reschedule a delivery. Requests to install an app such as AnyDesk, TeamViewer or an APK.
7. Transfers to an alleged safe or verification account, and emergency requests to send money quickly or in secret through UPI, Google Pay, PhonePe or Paytm, often to a new number or someone else’s account.
8. Claims of an illegal parcel linked to your name or ID. Failed-delivery claims that ask you to update an address, open a link or pay a redelivery fee.
9. Threats of KYC expiry, SIM blocking or electricity disconnection.
10. Prize and lottery claims that ask for bank details, personal information, a link visit or an upfront fee. Fees to receive a refund, start a job, release a held parcel or withdraw task earnings.

Paste a message or type what you heard in **Try it yourself**. It uses the same rules and classifier as live guarding and shows the reasons and highlighted words when a rule fires. If no known warning signs are found, hang up if the caller asks for money, a code, or to open a link. On phones, **Menu** opens the guide, Read aloud and Settings.

### Text evaluation

The primary held-out set has 65 synthetic scams and 65 genuine scenarios. The independent paraphrase challenge has 33 scams and 33 genuine scenarios across all three language forms. Stage 13 adds 45 scam and 45 genuine ASR-noisy windows. Recall is the share of scams that reached red. The false-positive rate (FPR) is the share of genuine scenarios that reached red. The following table reports the earlier rules and TF-IDF fallback. The Stage 13 model has a separate release gate. [Test data](data/test.jsonl) · [Paraphrases](data/paraphrase.jsonl) · [ASR-noisy windows](data/stage13-asr.jsonl)

| Language and script | Rules only recall | Rules only FPR | Rules + model recall | Rules + model FPR |
| --- | ---: | ---: | ---: | ---: |
| Overall | 100% (65/65) | 0% (0/65) | 100% (65/65) | 0% (0/65) |
| English | 100% (25/25) | 0% (0/25) | 100% (25/25) | 0% (0/25) |
| Hindi (romanised) | 100% (25/25) | 0% (0/25) | 100% (25/25) | 0% (0/25) |
| Hindi (Devanagari) | 100% (15/15) | 0% (0/15) | 100% (15/15) | 0% (0/15) |

The independent reviewer tested unseen paraphrases. The original detector caught **2/22** scams and flagged **3/17** safe calls. The reviewer measured **18/22** scams caught and **2/17** safe calls flagged on the first revision, before follow-up fixes. The fixed-set table above measures a separate dataset. [Independent review rounds](docs/evidence/README.md#review)

Stage 10 added regression coverage for number-block robocalls, pressured returns of allegedly mistaken payments, and investigation claims that lead into camera control and secrecy demands. The current 24-script Stage 10 set is held out from training. [Stage 10 data](data/stage10-probe.jsonl) · [Before and after results](docs/evidence/README.md#stage-10-detection-gaps)

A fresh reviewer probe found four more misses. The Stage 10 follow-up tests incoming wallet credits with repayment pressure, IVR handoffs to customer care, and camera demands paired with an officer’s introduction and a case notice. The current follow-up set has 21 scripts. The reviewer confirmed the private retest caught **7/7** scams and flagged **0/7** genuine messages. [Follow-up data](data/stage10-followup.jsonl) · [Review and follow-up results](docs/evidence/README.md#stage-10-review-follow-up)

A second blind probe caught **5/8** scams before the next fixes. The current second-probe set has 24 scripts. The expanded rules cover pressured returns after a caller claims to have sent money, regulator impersonation with a cutoff threat, and routine maintenance notices. [Second-probe characterization](data/stage10-second.jsonl) · [Second blind probe and audit](docs/evidence/README.md#stage-10-second-blind-probe)

Stage 12 extends the shared detector to formal SMS, WhatsApp and email text pasted into the message checker. It recognizes supplied links and callback numbers alongside restriction threats, short deadlines or payment and verification demands. It also checks for APK links, paid microtask and investment offers, advance fees, payment approvals to receive money, and payment redirection. The current independent probe has 66 messages. All six held-out sets meet the 90% recall and 10% false-positive limits at the red threshold of 70. [Message probe](data/message-probe.jsonl) · [Current gate results](docs/evidence/README.md#stage-12b-telugu-dropped)

### Stage 17

| Red alerts | Main | Stage 17 | Target |
| --- | ---: | ---: | ---: |
| Real dev scams | 50/59 | 50/59 | ≥50/59 |
| Real dev genuine | 21/36 | 21/36 | ≤21/36 |
| Holdout C scam / genuine | 44/54 / 11/54 | 44/54 / 11/54 | ≥44/54 / ≤11/54 |
| Holdout D scam / genuine | 44/54 / 3/54 | 44/54 / 3/54 | ≥44/54 / ≤3/54 |
| Holdout E scam / genuine | 46/54 / 1/54 | 47/54 / 1/54 | ≥46/54 / ≤1/54 |
| Six fixed TF-IDF sets scam / genuine | 167/167 / 0/164 | 167/167 / 0/164 | ≥167/167 / ≤0/164 |
| E5 message probe scam / genuine | 36/36 / 3/30 | 36/36 / 3/30 | ≥36/36 / ≤3/30 |
| E5 noisy ASR scam / genuine | 34/45 / 0/45 | 34/45 / 0/45 | ≥34/45 / ≤0/45 |

E5 noisy ASR reached Careful or above on 42/45 scams in both runs.

| Sealed real transcripts (set 3) | Scam red | Genuine red |
| --- | ---: | ---: |
| main (Stage 16) | 20/21 | 12/13 |
| Stage 17 | 20/21 | 12/13 |

The reviewer scored YouTube auto-captions from 34 unseen public Hindi call recordings once per policy after deduplicating against all development sets.

On sealed call text, Stage 17 matches main. Real-call false alarms remain high, and the sealed set leans toward pushy sales and loan-recovery calls. The expected gain is in on-device speech capture because Android now scores stable partials that never finalize. A OnePlus replay is pending.

Stage 18 Redmi Hindi replay (14 recordings, 150 s cap per clip) — scam red 8/8 (median first red ≈44 s, range 11.6–120.7 s), genuine 3/6 red, 1/6 Careful and 2/6 Safe. [Stage 18 evidence](docs/evidence/README.md#stage-18-android-first-run-readiness)

Stage 19 message checks — model scam red 46/50 → 50/50, genuine red 1/10 → 0/10. Fallback scam red 18/50 → 43/50, Careful or above 33/50 → 50/50, genuine red 0/10 → 0/10. [Stage 19 evidence](docs/evidence/README.md#stage-19-website-message-checks)

The rejected grounding gate reached 43/59 scam and 18/36 genuine reds on real dev. Its scam-red counts on C, D and E were 36/54, 34/54 and 38/54. [Stage 17 evidence](docs/evidence/README.md#stage-17-real-call-accuracy-part-2)

| Component | SHA-256 |
| --- | --- |
| Source | `56ca6c340d09d0cba0432eb1d216828d3695d618d5cd4c2d2935a67ceb3aef8e` |
| Live policy | `7b145a596aba1d5542f3c33ae57ab17753848b420f7dbdae0882a94b1febb88d` |

### Voice clip evaluation

These historical CPU measurements cover the eight current synthetic clips with the default model for each language. [Audio evaluation](docs/evidence/audio-eval.md#bundled-voices-and-app-defaults)

| Shipped clips and default model | Correct verdicts | Scams caught |
| --- | ---: | ---: |
| English · Base · eSpeak NG | 4/4 | 2/2 |
| Hindi · Small · one MMS-TTS and three Indic Tiny TTS clips | 4/4 | 2/2 |
| Total | 8/8 | 4/4 |

### Limitations

- Web detection depends on the words Whisper hears. Noise, accents, mixed languages or a slow device can cause misses. During an Android cellular call, run the browser on a second device or use the native Android app. After a call or message, paste the suspicious words into **Try it**.
- English and auto-language clip checks use Whisper Base (about 77 MB). Live guarding and clip checks use Whisper Small (about 250 MB) for Hindi. The live guard prompt shows the larger model size and Wi-Fi guidance before you start. The shared speech runtime adds about 23 MB before compression. A first download needs a connection, and browsers can evict cached files.
- A genuine request for a shared-login OTP can trigger a warning. A low score cannot establish the caller's identity. The owner's OnePlus baseline flagged 12 of 15 recorded scam calls and 3 of 9 genuine calls. [Stage 15 results](docs/evidence/README.md#stage-15-real-world-accuracy)

## Check your own audio file

In the app, open **Check a voice clip**, choose a file (MP3, M4A, WAV, OGG or WebM, up to five minutes and 30 MB), select its language or automatic detection, then tap **Check this clip**. Review the words and highlighted cues. Tap **Clear check** to clear the app's copy and result.

For local CPU evaluation, install FFmpeg and put it on your PATH. Keep private files in a folder outside the checkout.

```sh
npm run eval:audio -- <folder>
```

Add `--model small` before the folder to use Whisper Small. The runner recognises language and expected verdict from names such as `en-scam-01.m4a` and `hi-genuine-01.wav`. Private-folder runs print aggregate statistics. Real voices are never committed. Run `npm run eval:audio -- --model base` to reproduce a bundled Base sample run. [Audio evaluator](scripts/eval-audio.mjs)

## Local setup

Use Node.js 22 and npm from the repository root.

```sh
npm ci
npm run dev
npm test
npm run build
```

- Run `npm run lint`, `npm run typecheck` and `npm run test:eval` for lint, types and the fixed text evaluation.
- Install Chromium with `npx playwright install chromium`, then run `npm run test:e2e`. Playwright builds its own test-mode preview on port 4174 for `/?speech=mock`. CI runs the desktop and Pixel 7 projects with retries. Automated axe checks cover WCAG 2.1 A/AA on the landing, clip checker and red alert. Playwright also checks offline startup, the manifest and on-demand caching of the speech runtime.
- On Windows, launch tests from an uppercase drive-letter path such as `C:\Users\DELL\callguard` if Vitest reports `Cannot read properties of undefined (reading 'config')` from a lowercase path.
- On Linux, install from the project root so `.npmrc` skips the unused ONNX Runtime CUDA download.
- Use Python 3.13 in a virtual environment for classifier training. Run `python -m pip install -r training/requirements.txt` and `python training/train.py` from the repo root. [Training and reproducibility](training/README.md)
- AI scam model (beta), runs on this device. The live guard uses contextual E5 when available and rolling rules plus TF-IDF while it loads or fails. The Stage 16 genuine-confidence veto can lower model-only red warnings to Careful. [Stage 16 evidence](docs/evidence/README.md#stage-16-recall-first-continuation)

| Stage 16 candidate | Real scam red | Real genuine red | C scam / genuine red | D scam / genuine red | E scam / genuine red |
| --- | ---: | ---: | ---: | ---: | ---: |
| Main | 34/36 | 16/20 | 44/54 / 11/54 | 44/54 / 4/54 | 46/54 / 2/54 |
| Heads-only refit | 18/36 | 4/20 | 42/54 / 9/54 | 40/54 / 2/54 | 47/54 / 1/54 |
| Four tuned layers | 22/36 | 3/20 | 44/54 / 9/54 | 45/54 / 3/54 | 47/54 / 1/54 |
| Six tuned layers | 23/36 | 5/20 | 47/54 / 12/54 | 46/54 / 3/54 | 47/54 / 1/54 |
| Shared-encoder veto | 33/36 | 13/20 | 44/54 / 11/54 | 44/54 / 3/54 | 46/54 / 1/54 |

All rows above are development results. The frozen candidate reached the target of at least 32/36 real scam reds and exceeded the genuine-alert limit of 4/20.

| Sealed real transcripts | Scam red | Genuine red |
| --- | ---: | ---: |
| main | 18/23 | 11/16 |
| Stage 16 veto | 17/23 | 8/16 |

The reviewer replayed YouTube auto-captions from 39 unseen public Hindi call recordings once per policy with `eval-captions.mjs`, using main's code with the new replay helpers after reproducing main's prior per-file results on an earlier set.

The one scam call downgraded from red stayed at Careful. Real-call false alarms remain high at 8/16, and the on-device model is the limiting factor. The veto missed both targets of at least 90% scam reds and at most 10% genuine reds.

### [Stage 22 notice checks](docs/evidence/README.md#stage-22--website-notice-scoring)

0/27 · 1/27 · 50/50 · 43/50 · 42/45 · 34/45 · 0/45

## Stack and hosting

Vite, React and strict TypeScript power the interface, with Tailwind CSS and shadcn/ui components. Vite PWA and Workbox cache the shell and fetch the threaded WASM runtime on demand. Transformers.js runs Whisper on the device. Web Speech Synthesis uses installed local voices. A Python/scikit-learn trainer exports JSON for browser inference. GitHub Actions runs Vitest, Playwright and the Python reproducibility check. Vercel serves the static `dist` build and the optional second opinion function. [Hosting configuration](vercel.json)

Visual components from ThreeUI Community (MIT). The bundled clips use computer voices from eSpeak NG, Meta MMS-TTS and Sulabh Katiyar’s Indic Tiny TTS trained on AI4Bharat Rasa. [Third-party notices](THIRD_PARTY_NOTICES.md)

## How Codex was used

Codex researched the threat model, mapped the challenge stages, implemented the detector and browser flows, ran tests and incorporated independent review findings. The stage evidence links the work, PRs, CI runs and screenshots, and explains how to generate the Codex session export for submission. [Threat model](docs/understand.md) · [Delivery plan](docs/plan.md) · [Stage evidence and export instructions](docs/evidence/README.md) · [Submission guide](docs/submission.md) · [90-second demo script](docs/evidence/demo-script.md)

## Licence

TBD by the author
