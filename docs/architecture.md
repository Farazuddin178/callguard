# CallGuard architecture

CallGuard listens to a speakerphone after an explicit **Guard this call** tap. It supports Hindi and English, including romanised Hindi and Hinglish in the detector. Use the Android app to guard on the same phone, or open the web PWA on a second device next to the speakerphone.

```mermaid
flowchart TB
    subgraph Web["Web PWA · on device · call audio and text stay here"]
        direction TB
        webTap["Tap Guard this call"] --> webMic["Speakerphone microphone"]
        webMic --> worklet["AudioWorklet · resample and batch"]
        worklet --> whisper["Whisper worker · WebGPU or WASM"]
        whisper --> webDetect["Scam rules + local sentence encoder"]
        webDetect --> webScore["Live call policy and contributing segments"]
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
        detectJs --> androidScore["Live call policy and contributing segments"]
        androidScore --> androidAlert["Red overlay and offline Android TTS"]
    end
```

- **Web.** The PWA batches microphone samples in an AudioWorklet, transfers them to the Whisper worker, and scores ASR segments in the browser. The same live-call policy runs on Android. It retains up to 60 seconds of evidence for corroboration and identifies the contributing segments on a red alert. [AudioWorklet](../src/speech/capture.worklet.ts) · [Whisper worker](../src/speech/whisper.worker.ts) · [Live-call policy](../src/detect/live-call.ts)
- **Android.** The accessibility service displays the guard control without reading screen content. On API 33 and later, the app tries the on-device speech provider when the selected model is installed and the provider reads the PCM pipe. Installed Vosk models can supply a fallback or an English stream alongside Hindi. The shared scorer combines rules and the calibrated encoder output. A separate local WebView runs the same encoder code after verifying the downloaded model through its pinned manifest. [Android setup and device checks](../android/README.md) · [Shared scorer entry point](../src/detect/android.ts)
- **Privacy.** Audio and text stay in memory and clear when guarding ends. Setup can download app and model files. The optional family alert opens WhatsApp with a fixed message when the user chooses to share. [Privacy notice](../PRIVACY.md)
