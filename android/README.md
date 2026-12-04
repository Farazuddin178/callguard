# CallGuard for Android

CallGuard checks speakerphone cellular calls after you tap **Guard this call**. Choose the language you expect to hear, allow microphone access, and turn on CallGuard under installed accessibility services. Grant optional phone-state access to detect call waiting and call changes reported by telephony. Without that permission, CallGuard relies on Android’s call audio mode changing. Android’s public call-state callbacks report ringing, off-hook and idle, so switches that leave both call state and audio mode unchanged are indistinguishable to CallGuard. On Android 13 or later, if Android blocks a sideloaded APK, open CallGuard’s **App info → ⋮ → Allow restricted settings**, then return to Accessibility. [Android call-state listener](https://developer.android.com/reference/android/telephony/TelephonyCallback.CallStateListener)

On Android 13 (API 33) or later, CallGuard first asks Android’s on-device recognizer to use the installed model for the selected language (`hi-IN` or `en-IN`). Android selects the provider. The setup checklist refreshes on return to the app and periodically while it is open. The speech step requests the selected Android model when available and downloads verified Vosk speech in parallel. Either installed model marks speech ready. If the checklist shows Accessibility enabled but disconnected, open Accessibility and turn CallGuard off and back on.

CallGuard captures speakerphone audio and sends PCM through a pipe to the speech service on the same phone for offline recognition. The provider can need internet to download models. CallGuard uses the on-device factory exclusively. Some providers can open their microphone if they ignore Android’s external-audio option. During an explicitly started session, CallGuard checks for bytes consumed from the pipe before accepting results and cancels a provider that fails to read it. If Android on-device speech is unavailable, CallGuard uses installed Vosk models locally. [Android on-device recognition](https://developer.android.com/reference/android/speech/SpeechRecognizer) · [External audio and segmented sessions](https://developer.android.com/reference/android/speech/RecognizerIntent#EXTRA_AUDIO_SOURCE)

### Vosk backup models

| Language | Model | Download |
| --- | --- | ---: |
| Indian English | `vosk-model-small-en-in-0.4` | 36 MB |
| Hindi | `vosk-model-small-hi-0.22` | 42 MB |

The sizes are approximate. To add English alongside Hindi, select English, download the Vosk backup from the checklist, then switch back to Hindi. The installer reuses verified models, checks exact byte length and SHA-256, and unpacks each model in private app storage. **Delete downloaded models** removes CallGuard’s Vosk and AI files. Android manages its own speech models. [Vosk model catalog](https://alphacephei.com/vosk/models)

The listening pill keeps the microphone indicator and **Stop** above the scrolling details. The details name the engine and active languages and show up to four recent words per language. With Hindi as the primary language, an installed Vosk Indian English model can run alongside Android on-device speech. If English falls behind, the primary language continues. Full fallback tries dual Vosk and then single Vosk. When a language is missing, tap **Set up languages after the call** and then **Open language setup** after hang-up.

CallGuard evaluates changed partials every 250 ms with the fallback scorer and at most every 500 ms with the AI model. It checks rules on each active stream and embeds the latest combined text in a local WebView using the same tokenizer, encoder, and heads as the browser. The scorer displays the highest risk and keeps the rule explanations from every stream. When only the model detects a pattern it can show the model’s top categories. The device target is 2–3 seconds from the start of a clear warning cue while already listening. **Test it** uses the same capture, engine selection, and scoring as live calls. It plays the bundled clip for the selected language and reports tap-to-warning time, including startup and the clip’s lead-in.

The **On-device AI model** step shows the download size when the APK pins a reviewed model manifest. Setup verifies each asset against the APK’s SHA-256 pin before installation in private storage. The runtime uses single-threaded WASM. The WebView serves only the packaged code and verified model files through request interception on its localhost origin. The microphone, audio, and transcript are independent of the model download. The rule and TF-IDF fallback works while the encoder is warming up or if it is unavailable. [Android local WebView content](https://developer.android.com/develop/ui/views/layout/webapps/load-local-content)

After a completed segment, Android recognition can restart within the same guard session. Recoverable errors and sessions that end without a final use bounded back-off before Vosk takes over. If Speech Check switches engines, it stops the old playback and replays the clip once the replacement is ready. Audio chunks can be skipped during a restart or pipe backpressure because CallGuard keeps no audio backlog. Stop, hang-up, detected call waiting or handover, and 60 seconds of silence measured from the microphone cancel pending restarts. The generated scorer targets ES2017 for the Android 8 WebView fallback.

## Build and install on Windows

Run these commands from the repository root. The project uses Gradle 9.1.0 with Android Gradle Plugin 9.0.1 and a Java/Kotlin 17 toolchain. Gradle can run on the reviewer’s Android Studio JBR 25 and obtain JDK 17 through Foojay if it is missing locally. Install API 36 explicitly. The installed API 34 and 37 platforms do not satisfy `compileSdk = 36`. Node 22 is used to regenerate the Android assets. [Gradle JVM compatibility](https://docs.gradle.org/current/userguide/compatibility.html) · [AGP requirements](https://developer.android.com/build/releases/agp-9-0-0-release-notes)

```powershell
$env:JAVA_HOME = 'C:\Program Files\Android\Android Studio\jbr'
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$sdkManager = Join-Path $env:ANDROID_HOME 'cmdline-tools\latest\bin\sdkmanager.bat'
& $sdkManager --licenses
& $sdkManager 'platforms;android-36' 'build-tools;36.0.0' 'platform-tools'

npm ci
npm run build:android-detect
npm run build:android-detect -- --check
npm run build:android-semantic
npm run typecheck
npm run lint
npm test

Push-Location android
.\gradlew.bat --version
.\gradlew.bat :app:testDebugUnitTest :app:assembleDebug
Pop-Location

$adb = Join-Path $env:ANDROID_HOME 'platform-tools\adb.exe'
& $adb devices -l
& $adb install -r android\app\build\outputs\apk\debug\app-debug.apk
& $adb shell am start -n org.callguard.android/.MainActivity
```

### Benchmark both Stage 13 encoders

After running the Stage 13 trainer, choose each candidate in turn. Use the same unlocked phone, language, and synthetic test phrases for both candidates. Test during a consenting speakerphone call and repeat with Wi‑Fi and mobile data off. The local debug installer checks that the APK pins the exact candidate and verifies every file before transferring it by ADB.

```powershell
$candidate = 'e5-small' # Then repeat with 'minilm-l12'
$bundle = (Resolve-Path (Join-Path '.stage13-work\candidates' $candidate)).Path
npm run build:android-semantic
$env:CALLGUARD_STAGE13_BENCHMARK_MANIFEST = Join-Path $bundle 'manifest.json'
try {
    Push-Location android
    try { .\gradlew.bat :app:assembleDebug } finally { Pop-Location }
} finally {
    Remove-Item Env:CALLGUARD_STAGE13_BENCHMARK_MANIFEST
}
.\android\scripts\install-semantic-model.ps1 -Bundle $bundle -Adb $adb
& $adb logcat -T 1 -v raw -s 'CallGuard:D' '*:S' |
    Select-String -Pattern '^semantic_inference_ms=\d+$' |
    ForEach-Object { $_.Line } |
    Set-Content ".stage13-work\$candidate-phone.log"
# Speak the same synthetic test phrases in both runs. Press Ctrl+C after at least 10 samples.
```

```powershell
.\android\scripts\summarize-semantic-model.ps1 `
    -E5Log '.stage13-work\e5-small-phone.log' `
    -MiniLMLog '.stage13-work\minilm-l12-phone.log'
```

The summary writes `.stage13-work/phone-latency.json` with the number of inference windows and p50 and p95 milliseconds for each model. Each sample times the bridge and model inference for one window after model load. After the selected bundle passes the gates, serve its static files and verify the setup download on a fresh install using the same pinned manifest. `CALLGUARD_SCAM_MODEL_BASE` can override the download base for a build. It defaults to `https://callguard-six.vercel.app/scam-model/`. Use `training/stage13-release-manifest.json` as the small reviewed pin for builds without a generated `public/scam-model/manifest.json`.

## Device notes

- **OnePlus CPH2707 (Android 16).** On a cellular speakerphone call with Hindi selected, Android on-device speech kept the guard Safe through about 50 s of ordinary conversation. The scripted digital-arrest segment reached Careful at 55 s after the Guard tap and red 3.1 s later. The measured time from audio chunk to alert was 411 ms.
- **OPPO CPH2357 (ColorOS, Android 14).** Setup and the built-in speaker test worked, with red in 7.4 s. During a cellular call with speaker routing active and call volume at maximum, `VOICE_RECOGNITION` peaked at about 1,950 of 32,767 and recognized almost no words. Guard stopped after 60 s of silence in both attempts. ColorOS in-call processing appears to filter the far-end voice from the microphone. Testing other audio sources would require a privacy review.

[Real speakerphone call evidence](../docs/evidence/README.md#real-speakerphone-call-check)

## Verify on the OnePlus

Use a test call with a consenting caller and synthetic phrases. Keep any screenshot free of call identifiers.

1. Choose Hindi. Download the Android Hindi model if available and check **Speech Check** for its installed status. With the media volume up and headphones disconnected, tap **Test it**. Confirm the Android on-device engine, recognized Hindi words, and the timed red warning on the bundled Hindi clip. Repeat after disconnecting Wi-Fi and mobile data.
2. Start a cellular call, keep the phone unlocked, and turn on speaker. Confirm the floating button appears and can be moved. Wait before tapping and confirm Android shows no microphone use by CallGuard. Tap the button and confirm the microphone indicator and **Stop** stay visible.
3. Stay quiet while the remote test caller speaks in Hindi and English. Check the active engine and time the warning from the start of a clear warning cue. Ask the caller to continue speaking to test partial recognition. Check **Show call controls** and compare a quiet test with a loud test at a safe distance. Note raw peaks and limiter counts.
4. Try **Call 1930** while the call is active and verify it prompts you to hang up. After hang-up, open the dialer from the red warning and check that 1930 is prefilled. Cancel the dialer during the test. In a separate red test, enable Family alert and check that WhatsApp has only a generic one-line alert. Cancel before sending.
5. In separate sessions, verify that Stop, call end, 60 seconds without microphone activity, screen lock, and disabling the service each end microphone use. Turn on call waiting and have a second caller ring while guard is active. Check that the microphone and preview switch off as soon as the second call appears, and stay off after answering until another guard tap. Repeat with phone-state access denied to check the audio-mode fallback. Try landscape with the largest system font and check that the microphone indicator and **Stop** stay visible while the other details scroll. Check that **I hung up** closes a red warning.
6. Turn off Wi-Fi and mobile data while keeping cellular voice available, then repeat the call. Verify Vosk fallback on a configuration without an installed Android model for the selected language. If only English Vosk is installed, confirm the pill shows English and the missing language. Queue language setup, end the call and check the post-call shortcut.

During a controlled call, inspect routing and debug metrics with these commands. `engine` is the active backend. `speech_recognizer_error` is the numeric code reported by Android. `platform_fallback` and `cause` record why CallGuard switched from that recognizer. `rtf_*_x1000` reports Vosk or CallGuard’s pipeline time divided by audio duration, multiplied by 1,000. A value of 1,000 is real time. The Android service’s internal decoder time is unavailable to CallGuard. `clipped_chunks` counts raw chunks above a peak of 28,000 that went through the software limiter. The limiter gives decoders headroom after capture. `partials` and `segments` count accepted nonempty hypotheses over each minute, with shorter windows flushed when capture ends or switches engines. `partial_to_alert_ms` uses the first scored partial with a rule or model explanation. For Android results, `chunk_to_alert_ms` uses the pipe’s most recent successful write when the hypothesis arrived. Measure the full spoken-cue latency separately on the OnePlus. Debug logs contain no words or PCM. Release builds emit no CallGuard diagnostics.

```powershell
& $adb shell dumpsys audio | Select-String 'MODE_IN_CALL|VOICE_RECOGNITION|org.callguard.android|silenced'
& $adb logcat -v time -s 'CallGuard:D' '*:S'
```

Verify the Android web notice and **Try it** route with `npm run test:e2e`. On the OnePlus, start a separate test call and open the web app on the same phone. The Android-only microphone notice appears after three seconds of exact-zero samples once capture has started. Other browsers use the normal 60-second silence timeout.

## Acoustic evaluation with public recordings

Use the debug APK on an unlocked phone. Complete the speech row in **CallGuard setup** for each test language. The eval and benchmark installer scripts grant microphone access, enable CallGuard in Accessibility, verify that the service binds, and toggle the service if it remains disconnected. Eval checks speech readiness for every requested language before copying the first clip. Stay off calls, disconnect headphones and Bluetooth audio, and set a repeatable media volume. The debug receiver requires Android’s `DUMP` permission, which is available to the authorized ADB shell. An explicit ADB broadcast starts the same capture, limiter, recognizer, scorer, overlays and offline warning voice as **Test it**, with audio played through the phone speaker.

Keep public recordings and the results CSV in a local folder **outside the repository**. Use anonymous file IDs such as `hi_001.mp3` with letters, digits, dots, underscores or hyphens and no `..`. Never commit recordings, transcripts, original filenames with identifiers, or raw CSVs. The script pushes each recording into `/data/local/tmp`, copies it into the debug app’s private `files/eval/` with `run-as`, and removes the staging copy before starting playback. It removes the private copy after each run, including errors and Ctrl+C while ADB remains connected. At startup it also removes the old external `/sdcard/Android/data/org.callguard.android/files/eval` folder created by the earlier script. Delete the local recordings after use and record only numeric metrics, outcome enums and rule IDs in [the evidence log](../docs/evidence/README.md#stage-11-android-acoustic-evaluation).

From the repo root, run PowerShell with one authorized ADB device:

```powershell
.\android\scripts\eval-clips.ps1 -Folder 'C:\local\callguard-clips' -MaxSeconds 180 -OutCsv 'C:\local\callguard-eval.csv'
```

Pass `-Lang hi` or `-Lang en` to use one language for the folder. Without it, the script checks `hi_001.mp3.lang` and then `hi_001.lang` for a language tag, then checks the `hi_` or `en_` prefix. The script recognizes common audio extensions including MP3, M4A, WebM, Ogg and WAV. Actual codec support comes from Android’s MediaPlayer. An unsupported codec or unreadable media stream returns `ERROR` with the reason ID `PLAYBACK_UNSUPPORTED_OR_UNREADABLE`.

Playback stops at the first red warning, end of clip, the playback limit, or **Stop**. `-MaxSeconds` defaults to 180 and accepts 1–3600. Use `-ContinueAfterRed` to keep evaluating after the first warning. The normal warning speaks over the clip in this mode and may be picked up by the microphone. At natural clip end, capture allows the same 2.5 seconds for the last recognition results as **Test it**. The usual silence, screen lock and call-interruption behavior still applies.

The script appends rows for completed clips and summarizes RED, CAREFUL, SAFE, and median first-red time. If readiness or a replay fails, it stops with the reason and keeps any completed rows. It waits for playback setup and then for the shorter of the clip length or playback limit plus 20 seconds. First-alert times are from playback start, with `-1` for a threshold the clip never reached. `played_ms` is the MediaPlayer position when the run stopped. `engine` is the last selected engine if recognition fell back mid-clip. `rule_ids` lists unique hits across the run. Counts cover accepted recognition hypotheses and limited chunks, including the recognition period after natural clip end.

Run `./android/scripts/fresh-device-check.ps1` from the repo root to **clear CallGuard’s settings and downloaded models**, open the debug APK, and print the four checklist states. Android manages its speech models separately, so an installed Android speech model may survive the app reset.

For a manual run, use the same staging steps. Android 16 scoped storage can leave files pushed directly to the external app folder owned by the ADB shell, causing `FILE_UNAVAILABLE`. The Gradle task `:app:checkReleaseEvalIsolation` verifies the release manifest and classes.

```powershell
& $adb shell run-as org.callguard.android mkdir -p files/eval
& $adb push 'C:\local\callguard-clips\hi_001.mp3' /data/local/tmp/cg_eval_hi_001.mp3
& $adb shell chmod 644 /data/local/tmp/cg_eval_hi_001.mp3
& $adb shell run-as org.callguard.android cp /data/local/tmp/cg_eval_hi_001.mp3 files/eval/hi_001.mp3
& $adb shell rm -f /data/local/tmp/cg_eval_hi_001.mp3
& $adb shell am broadcast -n org.callguard.android/.EvalClipReceiver -a org.callguard.android.debug.EVAL_CLIP --es file hi_001.mp3 --es lang hi --ei max_seconds 180 --ez continue_after_red false
& $adb logcat -v raw -s 'CallGuard:D'
# After the result, press Ctrl+C to exit logcat, then delete the private copy.
& $adb shell run-as org.callguard.android rm -f files/eval/hi_001.mp3
```

## Release APKs

Once the checks and device review pass, a repository owner can tag the reviewed commit. The workflow runs the Android tests and attaches the APK to the matching GitHub Release.

```powershell
git tag android-v0.1.0
git push origin android-v0.1.0
```

The default artifact is `CallGuard-debug.apk`. Android requires the same signing key for an in-place update. The runner’s debug key can differ on later builds. To publish with a persistent key, create a keystore offline, back it up securely and add these GitHub Actions repository secrets before pushing a new tag.

| Secret | Value |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | Base64 of the release keystore file |
| `ANDROID_STORE_PASSWORD` | Keystore password |
| `ANDROID_KEY_ALIAS` | Alias of the signing key |
| `ANDROID_KEY_PASSWORD` | Signing key password |

With these secrets the release workflow runs `:app:assembleRelease` and attaches `CallGuard.apk`. A phone with a differently signed copy must uninstall it before installing the new one, which also removes settings and downloaded models. [Android signing](https://developer.android.com/studio/publish/app-signing) · [GitHub Releases](https://github.com/Farazuddin178/callguard/releases?q=android-v)
