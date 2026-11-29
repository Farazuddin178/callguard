---
name: callguard-android-check
description: Build and install the CallGuard debug APK and verify on-device speech, offline fallback and warning timing on a real speakerphone call.
---

# Check CallGuard on Android

1. Read `AGENTS.md` and follow the SDK and JDK setup in [android/README.md](../../../android/README.md). From the repository root run `npm run build:android-detect`, `npm run build:android-detect -- --check`, and `npm test -- tests/android-detect.test.ts`.
2. From `android/` run `./gradlew :app:testDebugUnitTest :app:assembleDebug` or `.\gradlew.bat :app:testDebugUnitTest :app:assembleDebug` on Windows. From the repo root, check `adb devices -l` and install with `adb install -r android/app/build/outputs/apk/debug/app-debug.apk`.
3. On the phone, enable the CallGuard accessibility service and grant microphone access. In **Speech Check**, confirm the engine, installed language models and offline availability. With the required models installed, run **Test it** in English, Hindi and Telugu and record the score and tap-to-warning time for each. Follow the device checklist for the real call. Test both the Android on-device engine when available and Vosk fallback without mobile data or Wi-Fi. Use a consenting remote caller, synthetic phrases, a speakerphone, and a mixed Hindi–English or Telugu–English run. Check Stop, call end and silence, and measure how long a clear cue takes to produce a warning. [Phone checklist and metrics](../../../android/README.md#verify-on-the-oneplus)
4. Record the device model, API, language, engine, outcomes and numerical metrics in [docs/evidence/README.md](../../../docs/evidence/README.md). Include peak scores, timing in milliseconds and, when available, RTF × 1,000, PCM peak and limiter count. Keep call data out of the evidence. Use only setup and completed practice screenshots with no identifiers. Mark device checks that could not be run as pending.
