# How your privacy is protected

Put the call on speaker. CallGuard turns on the microphone only when you tap Guard this call or Start speech check and allow access. You can see when the microphone is on. It stops when you tap Stop or I hung up, after 60 seconds of silence, or when you leave or switch away from the page. The sample call keeps the microphone off.

CallGuard checks calls and audio files on your device. It has no server that processes calls, and it does not use analytics or send your audio or words anywhere.

For a call, CallGuard keeps audio and words in temporary memory and clears them when the session ends. For a voice clip, tap Clear check or leave the clip checker to clear the app’s copy and words. Your original file stays where you saved it.

Your browser downloads the app from Vercel. First use of speech features may download speech files from the app and model files from Hugging Face. These downloads contain no call data. Once the app and speech files are cached, you can use them offline. Spoken warnings use an installed voice on your device when available.

Your browser saves your language (English or Hindi), speech check model, family alert setting and any family number you enter. You can remove these by clearing CallGuard’s site data.

Family alerts start off. If you turn them on, Tell my family opens WhatsApp with a short prepared message and the number you entered, if any. You decide whether to press Send. WhatsApp receives no call audio, transcript or detection reasons.

## Android

CallGuard asks you to enable its accessibility service in Android Settings. The service puts a guard button and warning overlays on screen during a cellular call. It subscribes only to window-state events and ignores their contents. It cannot retrieve the screen’s accessibility tree, read app content, perform gestures or control the call. Optional phone-state access helps detect call waiting and changes in the active call. Without it, the app follows changes in Android’s call audio mode. CallGuard does not access contacts, call history or phone numbers.

The app uses the microphone to hear the speakerphone after you tap **Guard this call**. **Test it** also starts the microphone after an explicit tap and plays a bundled synthetic sample. An indicator is visible whenever capture can be active. Capture stops on Stop, call end, detected call waiting or handover, 60 seconds without sufficient microphone activity, screen lock or screen off, or when the service is disabled. You must tap again to guard the next call. Leaving the setup app stops the practice test.

Android on-device speech, Vosk, and the shared scorer run on the device. When a supported Android model is installed, CallGuard passes microphone PCM through a pipe to the speech service running on this phone in on-device mode. CallGuard uses installed Vosk models if that service is unavailable, and never chooses a network recognizer. Audio and transcription are held in memory during the session. The listening pill shows up to four recent words per active language. CallGuard protects the live overlay from screenshots, closes the pipe and recognizer, and clears the preview, PCM buffers, and rolling text when you stop. A red warning can remain after the call with the triggered rule explanations so you can dismiss it or get help. CallGuard saves only language, the family alert preference and downloaded Vosk model files. It has no backend, analytics or crash reporting SDK.

Debug builds can report state changes, numeric audio peaks and processing times, risk scores and levels, and fixed rule IDs in Android logcat. They never log audio samples or recognized words. Release builds emit no CallGuard diagnostics.

Model downloads may use the internet. When you request an Android speech model, the phone’s speech service handles its download. CallGuard downloads Vosk models only when you choose to download them, verifies the pinned SHA-256 digest, and lets you delete those files in Settings. Spoken warnings use an installed offline Android voice when available. If you deliberately open the family alert after a call, WhatsApp receives the same short prepared message for your language. You choose the recipient and press Send yourself. **Call 1930** opens the system dialer after hang-up so you can place the call yourself.

Android APKs are distributed through GitHub Releases. Google Play’s Accessibility API policy prohibits its use for recording remote call audio. [CallGuard Android releases](https://github.com/Farazuddin178/callguard/releases?q=android-v) · [Google Play Accessibility API policy](https://support.google.com/googleplay/android-developer/answer/16558241)
