# How your privacy is protected

Put the call on speaker. CallGuard turns on the microphone only when you tap Guard this call or Start speech check and allow access. You can see when the microphone is on. It stops when you tap Stop or I hung up, after 60 seconds of silence, or when you leave or switch away from the page. The sample call keeps the microphone off.

CallGuard checks calls and audio files on your device by default. It uses no analytics. The optional cloud second opinion sends redacted call text only after you enable it.

For a call, CallGuard keeps audio and words in temporary memory and clears them when the session ends. For a voice clip, tap Clear check or leave the clip checker to clear the app’s copy and words. Your original file stays where you saved it.

Your browser downloads the app from Vercel. First use of speech features may download speech files from the app and model files from Hugging Face. These downloads contain no call data. Once the app and speech files are cached, you can use them offline. Spoken warnings use an installed voice on your device when available.

Your browser saves your language, speech check model, cloud AI consent, family alert setting and any family number you enter. Clear CallGuard’s site data to remove these preferences.

Family alerts start off. If you turn them on, Tell my family opens WhatsApp with a short prepared message and the number you entered, if any. You decide whether to press Send. WhatsApp receives no call audio, transcript or detection reasons.

## Cloud AI second opinion (OpenAI)

While you guard a call, CallGuard can send redacted words from the last 60 seconds to OpenAI through CallGuard’s proxy. It never sends audio. CallGuard stores and logs neither the text nor the answer. OpenAI may retain them for abuse monitoring. This feature needs internet. Turn it off anytime in Settings.

This feature starts off. If you agree in Settings, CallGuard can send up to 2,000 characters of finalized speech from the last 60 seconds through its Vercel proxy to OpenAI. CallGuard masks digit runs, sequences of number words, and dictated repetitions such as “double five.” It also masks card and ID numbers, emails, UPI IDs and URL paths and queries before sending. Other spoken details, such as names and addresses, may still be present. Audio stays on your device.

The web and Android clients keep call text and the cloud answer in session memory and clear them when guarding ends. The proxy stores and logs no request or response bodies. Its temporary rate limiter counts requests per IP using a salted digest. CallGuard disables Responses API storage. OpenAI may retain content in abuse-monitoring logs, typically for up to 30 days, unless approved data controls apply. [OpenAI API data controls](https://developers.openai.com/api/docs/guides/your-data)

Internet access is required. Turn **Cloud AI second opinion (OpenAI)** off in Settings at any time. The offline guard remains available.

## Android

CallGuard asks you to enable its accessibility service in Android Settings. The service puts a guard button and warning overlays on screen during a cellular call. It subscribes only to window-state events and ignores their contents. It cannot retrieve the screen’s accessibility tree, read app content, perform gestures or control the call. Optional phone-state access helps detect call waiting and changes in the active call. Without it, the app follows changes in Android’s call audio mode. CallGuard does not access contacts, call history or phone numbers.

The app uses the microphone to hear the speakerphone after you tap **Guard this call**. **Test it** also starts the microphone after an explicit tap and plays a bundled synthetic sample. An indicator is visible whenever capture can be active. Capture stops on Stop, call end, detected call waiting or handover, 60 seconds without sufficient microphone activity, screen lock or screen off, or when the service is disabled. You must tap again to guard the next call. Leaving the setup app stops the practice test.

Android on-device speech, Vosk, and the shared scorer run on the device. When a supported Android model is installed, CallGuard passes microphone PCM through a pipe to the speech service running on this phone in on-device mode. CallGuard uses installed Vosk models if that service is unavailable, and never chooses a network recognizer. Audio and transcription are held in memory during the session. The listening pill shows up to four recent words per active language. CallGuard protects the live overlay from screenshots, closes the pipe and recognizer, and clears the preview, PCM buffers, rolling text and cloud answer when you stop. A red warning can remain after the call so you can dismiss it or get help. CallGuard saves your language, family alert preference, cloud AI consent and downloaded models. It has no analytics or crash reporting SDK.

Debug builds can report state changes, numeric audio peaks and processing times, risk scores and levels, and fixed rule IDs in Android logcat. They never log audio samples or recognized words. Release builds emit no CallGuard diagnostics.

Model downloads may use the internet. When you request an Android speech model, the phone’s speech service handles its download. CallGuard downloads Vosk models only when you choose to download them, verifies the pinned SHA-256 digest, and lets you delete those files in Settings. Spoken warnings use an installed offline Android voice when available. If you deliberately open the family alert after a call, WhatsApp receives the same short prepared message for your language. You choose the recipient and press Send yourself. **Call 1930** opens the system dialer after hang-up so you can place the call yourself.

Android APKs are distributed through GitHub Releases. Google Play’s Accessibility API policy prohibits its use for recording remote call audio. [CallGuard Android releases](https://github.com/Farazuddin178/callguard/releases?q=android-v) · [Google Play Accessibility API policy](https://support.google.com/googleplay/android-developer/answer/16558241)
