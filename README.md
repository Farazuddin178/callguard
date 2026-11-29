# CallGuard

CallGuard warns older adults in India about scam calls in Telugu, Hindi or English while keeping their audio and words on their device.

Put the call on speaker and tap **Guard this call**. On the same Android phone, use the native APK. To guard with the web app, open it on a second phone or tablet next to the speakerphone. CallGuard gives a red **Hang up now** warning when it hears strong scam cues, explains those cues, and offers India's **1930** helpline for online financial fraud. It can speak the warning using an installed voice. Built for the GeeksforGeeks × OpenAI Build with Codex challenge. [Get the Android app](https://github.com/Farazuddin178/callguard/releases?q=android-v) · [Live web app](https://callguard-six.vercel.app) · [National Cyber Crime Reporting Portal](https://cybercrime.gov.in/Webform/Accept.aspx)

## Native Android

Android silences Chrome’s microphone during a cellular call on the same device. The Kotlin app uses an explicitly enabled accessibility service and `VOICE_RECOGNITION` microphone input to hear the speakerphone on supported devices. On Android 13 or later, CallGuard can feed that audio to the phone’s on-device speech service when the selected model is installed. Recognition stays on the phone. Download models in setup and keep Vosk models as an offline backup. During a call, turn on the speaker and tap **Guard this call**. The listening pill names the engine and active languages and previews a few words until capture stops. [Build, install and verify on a phone](android/README.md) · [Android privacy](PRIVACY.md#android) · [Reviewer device evidence](docs/evidence/README.md#stage-8-native-android)

The debug APK can play local public recordings through the phone speaker and measure the microphone-to-warning path. The reviewer script collects timing, risk scores and recognition counts in a local CSV. [Acoustic evaluation instructions](android/README.md#acoustic-evaluation-with-public-recordings)

## Try it in 30 seconds

1. Open the Stage 5 build and choose English, हिन्दी or తెలుగు.
2. Tap **Try a scam call**, then **Guard this call** on the practice phone. The words appear as the risk meter changes. Tap **Hang up** when it turns red. Choose **Real bank call** and tap **Answer** to see the same meter stay safe.
3. Open **How to use CallGuard** for the eight-picture guide. Use Back and Next, swipe, or press the arrow keys. **Read this step aloud** uses a matching installed voice. **Print this guide** puts all eight steps on one A4 sheet.

## Screenshots

The Stage 5 evidence includes wide desktop hero views, the mobile picture guide and the newest available capture of each localized screen. The screenshot suite also checks the first screen at 412 × 915. [Stage 5 evidence](docs/evidence/README.md#stage-5-landing-and-picture-guide)

The Stage 4 captures below document the published design before Stage 5.

| Language | Landing | Clip checker | Listening | Red alert |
| --- | --- | --- | --- | --- |
| English | [Landing](docs/evidence/img/stage-4a-landing-en-mobile-chromium.png) | [Clip checker](docs/evidence/img/stage-4a-clip-en-mobile-chromium.png) | [Listening](docs/evidence/img/stage-4b-listening-en-mobile-chromium.png) | [Red alert](docs/evidence/img/stage-4b-alert-en-mobile-chromium.png) |
| Hindi | [Landing](docs/evidence/img/stage-4a-landing-hi-mobile-chromium.png) | [Clip checker](docs/evidence/img/stage-4a-clip-hi-mobile-chromium.png) | [Listening](docs/evidence/img/stage-4b-listening-hi-mobile-chromium.png) | [Red alert](docs/evidence/img/stage-4b-alert-hi-mobile-chromium.png) |
| Telugu | [Landing](docs/evidence/img/stage-4a-landing-te-mobile-chromium.png) | [Clip checker](docs/evidence/img/stage-4a-clip-te-mobile-chromium.png) | [Listening](docs/evidence/img/stage-4b-listening-te-mobile-chromium.png) | [Red alert](docs/evidence/img/stage-4b-alert-te-mobile-chromium.png) |

<p>
  <img src="docs/evidence/img/stage-4a-clip-en-chromium.png" alt="English clip checker with a detected scam" width="260">
  <img src="docs/evidence/img/stage-4a-clip-hi-chromium.png" alt="Hindi clip checker with highlighted phrases" width="260">
  <img src="docs/evidence/img/stage-4a-clip-te-chromium.png" alt="Telugu clip checker with highlighted phrases and a beta notice" width="260">
</p>

The Stage 4b reviewer ran a clean `npm ci` outside the sandbox. Lint and typecheck passed, all 281 Vitest tests passed, and the production build passed (precache 21 entries, 1089.77 KiB). `npm audit --omit=dev --audit-level=high` found 0 vulnerabilities. Playwright end-to-end tests passed 42/42 on desktop and Pixel 7, including axe WCAG 2.1 AA and offline PWA coverage. The screenshot configuration passed 9/9 and produced the six reviewed Stage 4b mobile Chromium PNGs (200-290 KB each). The live smoke test (`playwright.live.config.ts`) against [CallGuard on Vercel](https://callguard-six.vercel.app) passed the privacy-header checks and confirmed that the English demo reaches the red alert.

Run `npm run screenshots` to capture the Stage 5 images. The listening and alert captures use a scripted speech source and simulated microphone indicator.

## How it works

```mermaid
flowchart TB
    subgraph Web["Web PWA · on device · call audio and text stay here"]
        direction TB
        webTap["Tap Guard this call"] --> webMic["Speakerphone microphone"]
        webMic --> worklet["AudioWorklet · resample and batch"]
        worklet --> whisper["Whisper worker · WebGPU or WASM"]
        whisper --> webDetect["Scam rules + text classifier"]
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

CallGuard has no processing server. English uses four-second listening windows. Hindi and Telugu send a batch after about eight seconds of voiced audio or after two seconds of silence following speech. The browser skips windows without sustained voice. If Whisper is busy, the next batch combines the waiting audio with up to half a second of overlap from the previous batch. The queue keeps the newest 24 seconds if the device falls that far behind. The rules check for tactics in the rolling text window, and a TF-IDF logistic regression model can add up to 20 points. Scores below 30 show **Safe**, 30–69 show **Be careful**, and 70 or more show **Scam likely**. The screen keeps the highest score and the rule reasons heard so far. Every red alert includes at least one rule reason. [Scoring](src/detect/score.ts) · [Classifier training and metrics](training/README.md)

Phones use the device processor (WebAssembly) for live calls and clip checks. The site enables up to four processing threads in browsers that support cross-origin isolation. On desktop, CallGuard may use the graphics processor first. If a batch contains unexpected writing systems or takes more than three times its audio duration, CallGuard retries that audio on the device processor. Open **Settings → Speech check** to see the current speech engine and whether it is keeping up. The timings and audio clear when you stop. [Stage 6 real-device finding](docs/evidence/README.md#stage-6-android-live-listening)

## Privacy

| AGENTS.md rule | What it means for you | Test coverage |
| --- | --- | --- |
| 1. User-started only | The microphone starts after an explicit tap to guard or start a speech check and browser permission. It stops on **Stop** or **I hung up**, after 60 seconds of silence, or when you leave or switch away from the page. | [Browser start, stop and sample tests](tests/e2e/guard.spec.ts) · [60-second timeout](tests/session.test.ts) |
| 2. Nothing leaves the device by default | CallGuard processes audio and text on the device. It sends neither and has no backend for calls or analytics. | [Network API test](tests/privacy.test.ts) · [Outbound host policy](tests/hosting.test.ts) |
| 3. Nothing is stored | Audio and words stay in memory and are cleared when the session ends. **Clear check** discards the clip check. Browser storage keeps the four preferences described in the privacy notice. | [Session cleanup](tests/session.test.ts) · [Clip buffer wiping](tests/clip-audio.test.ts) · [Storage and logging checks](tests/privacy.test.ts) |
| 4. Always visible | The screen shows a microphone indicator while the microphone is active, including during the red alert. | [Indicator before, during and after guarding](tests/e2e/guard.spec.ts) |
| 5. Family alerts are opt-in and user-sent | Off by default. If enabled, **Tell my family** opens WhatsApp with a fixed one-line message. You press Send. The link contains no transcript or reasons. | [Default setting and fixed WhatsApp link](tests/e2e/guard.spec.ts) |
| 6. Cloud dependencies are labelled | The download screen shows model preparation. The browser downloads the app and speech runtime from Vercel and model files from Hugging Face. These downloads contain no call data. Transcription runs on the device, and spoken warnings use matching local voices. | [On-demand runtime and offline reuse](tests/e2e/guard.spec.ts) · [Local-voice and browser speech API checks](tests/privacy.test.ts) |

The app shell can open offline after its first visit and service worker activation. Using Whisper offline also requires the speech files for the chosen model to finish downloading. [Privacy notice](PRIVACY.md) · [Six project requirements](AGENTS.md#non-negotiable-privacy-rules)

## What it detects

Seventeen rules cover ten categories across English, Devanagari Hindi, romanised Hindi, Telugu script and romanised Telugu. The rules also check mixed-script calls. For positive cues in Devanagari and Telugu, the matcher folds similar sounds and allows one edit for cue words of three or more aksharas, or two edits from six. It can also recover a misplaced word boundary. Highlights use the original words.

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

The primary held-out set has 90 synthetic scams and 90 genuine scenarios. The independent paraphrase challenge has 55 scams and 55 genuine scenarios across all five language forms. Both sets passed with 100% recall and zero false positives at the red threshold of 70. A separate set of 494 scripts trains the classifier. Recall is the share of scams that reached red. The false-positive rate (FPR) is the share of genuine scenarios that reached red. [Test data](data/test.jsonl) · [Paraphrases](data/paraphrase.jsonl)

| Language and script | Rules only recall | Rules only FPR | Rules + model recall | Rules + model FPR |
| --- | ---: | ---: | ---: | ---: |
| Overall | 100% (90/90) | 0% (0/90) | 100% (90/90) | 0% (0/90) |
| English | 100% (25/25) | 0% (0/25) | 100% (25/25) | 0% (0/25) |
| Hindi (romanised) | 100% (25/25) | 0% (0/25) | 100% (25/25) | 0% (0/25) |
| Hindi (Devanagari) | 100% (15/15) | 0% (0/15) | 100% (15/15) | 0% (0/15) |
| Telugu (romanised) | 100% (12/12) | 0% (0/12) | 100% (12/12) | 0% (0/12) |
| Telugu (Telugu script) | 100% (13/13) | 0% (0/13) | 100% (13/13) | 0% (0/13) |

The independent reviewer tested unseen paraphrases. The original detector caught **2/22** scams and flagged **3/17** safe calls. The reviewer measured **18/22** scams caught and **2/17** safe calls flagged on the first revision, before follow-up fixes. That round caught 12/15 English and romanised Hindi scams and 6/7 scams in the other three forms. The fixed-set table above measures a separate dataset. [Independent review rounds](docs/evidence/README.md#review)

Stage 10 added regression coverage for number-block robocalls, pressured returns of allegedly mistaken payments, and investigation claims that lead into camera control and secrecy demands. On the fixed 38-script Stage 10 set, red alerts rose from **5/18** to **18/18** scams and remained at **0/20** for genuine scenarios. The set was used to verify the rule fixes and kept out of classifier training. [Stage 10 data](data/stage10-probe.jsonl) · [Before and after results](docs/evidence/README.md#stage-10-detection-gaps)

A fresh reviewer probe found four more misses. The Stage 10 follow-up tests incoming wallet credits with repayment pressure, IVR handoffs to customer care, and camera demands paired with an officer’s introduction and a case notice. In the 35-script follow-up set, red alerts rose from **1/15** to **15/15** scams and stayed at **0/20** for genuine scenarios. The reviewer confirmed the private retest caught **7/7** scams and flagged **0/7** genuine messages. [Follow-up data](data/stage10-followup.jsonl) · [Review and follow-up results](docs/evidence/README.md#stage-10-review-follow-up)

A second blind probe caught **5/8** scams before the next fixes. On a new 40-script local set, red alerts improved from **11/20** to **20/20** scams and from **1/20** to **0/20** genuine scenarios. The expanded rules cover pressured returns after a caller claims to have sent money, regulator impersonation with a cutoff threat, and routine maintenance notices. [Second-probe characterization](data/stage10-second.jsonl) · [Second blind probe and audit](docs/evidence/README.md#stage-10-second-blind-probe)

Stage 12 extends the shared detector to formal SMS, WhatsApp and email text pasted into the message checker. It recognizes supplied links and callback numbers alongside restriction threats, short deadlines or payment and verification demands. It also checks for APK links, paid microtask and investment offers, advance fees, payment approvals to receive money, and payment redirection. The independent 90-message probe improved from **7/50 to 50/50** scams at red and from **1/40 to 0/40** genuine red alerts. [Message probe](data/message-probe.jsonl) · [Stage 12 results](docs/evidence/README.md#stage-12-message-style-scam-coverage)

### Voice clip evaluation

These CPU measurements use the twelve shipped synthetic clips and the app's default model for each selected language. **Telugu live guarding and clip checks are in beta.** [Audio evaluation](docs/evidence/audio-eval.md#bundled-voices-and-app-defaults)

| Shipped clips and default model | Correct verdicts | Scams caught |
| --- | ---: | ---: |
| English · Base · eSpeak NG | 4/4 | 2/2 |
| Hindi · Small · one MMS-TTS and three Indic Tiny TTS clips | 4/4 | 2/2 |
| Telugu (beta) · Small · Indic Tiny TTS | 2/4 | 0/2 |
| Total | 10/12 | 4/6 |

The optional Telugu fine-tune scored 3/4 on the shipped Telugu clips. It caught the OTP scam and missed the prize-fee scam. The app can use it for Telugu clip checks after the owner hosts the quantized export on Hugging Face or same-origin hosting. [Telugu Whisper export and hosting](docs/telugu-whisper.md)

### Limitations

- Web detection depends on the words Whisper hears. Noise, accents, mixed languages or a slow device can cause misses. During an Android cellular call, run the browser on a second device or use the native Android app. After a call or message, paste the suspicious words into **Try it**.
- English and auto-language clip checks use Whisper Base (about 77 MB). Live guarding and clip checks use Whisper Small (about 250 MB) for Hindi and Telugu by default. Both use the same Telugu fine-tune when the host configures it (about 110 MB). The live guard prompt shows the larger model size and Wi-Fi guidance before you start. The shared speech runtime adds about 23 MB before compression. A first download needs a connection, and browsers can evict cached files. [Telugu model setup](docs/telugu-whisper.md)
- A genuine request for a shared-login OTP can trigger a warning. A low score cannot establish the caller's identity. The text detector looks for scam tactics in what was said, including in computer-generated speech. Real-call detection accuracy is still unmeasured.

## Check your own audio file

In the app, open **Check a voice clip**, choose a file (MP3, M4A, WAV, OGG or WebM, up to five minutes and 30 MB), select its language or automatic detection, then tap **Check this clip**. Review the words and highlighted cues. Tap **Clear check** to clear the app's copy and result.

For local CPU evaluation, install FFmpeg and put it on your PATH. Keep private files in a folder outside the checkout.

```sh
npm run eval:audio -- <folder>
```

Add `--model small` before the folder to use Whisper Small. The runner recognises language and expected verdict from names such as `te-scam-01.m4a` and `hi-genuine-01.wav`. Private-folder runs print aggregate statistics. Real voices are never committed. Run `npm run eval:audio -- --model base` to reproduce a bundled Base sample run. [Audio evaluator](scripts/eval-audio.mjs)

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

## Stack and hosting

Vite, React and strict TypeScript power the interface, with Tailwind CSS and shadcn/ui components. Vite PWA and Workbox cache the shell and fetch the threaded WASM runtime on demand. Transformers.js runs Whisper on the device. Web Speech Synthesis uses installed local voices. A Python/scikit-learn trainer exports JSON for browser inference. GitHub Actions runs Vitest, Playwright and the Python reproducibility check. The Git-connected Vercel project serves the static `dist` build. [Hosting configuration](vercel.json)

Visual components from ThreeUI Community (MIT). The bundled clips use computer voices from eSpeak NG, Meta MMS-TTS and Sulabh Katiyar’s Indic Tiny TTS trained on AI4Bharat Rasa. [Third-party notices](THIRD_PARTY_NOTICES.md)

## How Codex was used

Codex researched the threat model, mapped the challenge stages, implemented the detector and browser flows, ran tests and incorporated independent review findings. The stage evidence links the work, PRs, CI runs and screenshots, and explains how to generate the Codex session export for submission. [Threat model](docs/understand.md) · [Delivery plan](docs/plan.md) · [Stage evidence and export instructions](docs/evidence/README.md) · [Submission guide](docs/submission.md) · [90-second demo script](docs/evidence/demo-script.md)

## Licence

TBD by the author
