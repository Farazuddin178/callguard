# Third-party notices

## ThreeUI Community 1.2.0

- ThreeUI Community's Kage, Sylva, Complete Shelf, Meng To Sketchbook, Editorial Intro, Newsletter Footer and interaction examples informed the design study. The Stage 5 hero uses the MIT-licensed `RibbonFieldBackground`, tinted and scheduled by CallGuard, with original contour artwork for the still image. The Stage 4 landing used the MIT-licensed Predictive Arc canvas. [Design notes](docs/design.md)
- [Community source](https://github.com/MengTo/threeui)

```text
MIT License

Copyright (c) 2026 Meng To

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Stage 5 fonts and icons

- Anek Latin, Anek Devanagari and Anek Telugu from Ek Type, self-hosted in CallGuard with Fontsource's Latin, Devanagari and Telugu subsets. SIL Open Font License 1.1. [Anek font project](https://github.com/EkType/Anek)
- Phosphor Icons for the interface and guide illustrations, with the regular weight throughout. MIT. [Phosphor React](https://github.com/phosphor-icons/react)
- Motion supplies the handset's pointer tilt and the hero headline's entrance. MIT. [Motion](https://github.com/motiondivision/motion)

## Synthetic sample clips

- English uses eSpeak NG via [espeak-ng npm 1.0.2](https://github.com/ianmarmour/espeak-ng.js), compiled to WebAssembly. Its synthesizer and formant voice data are GPL-3.0-or-later, with no non-commercial restriction. The English samples alternate the `+m3` and `+f3` voice variants. [eSpeak NG license](https://github.com/espeak-ng/espeak-ng#license).
- The Hindi SIM sample uses Meta MMS-TTS VITS weights under CC BY-NC 4.0, with a non-commercial condition. Local Transformers 4.48.2 and PyTorch 2.6.0 synthesized it. The replying voice uses a second pitch from the single-speaker model. The baseline used the same method for all Hindi and Telugu clips. [MMS Hindi](https://huggingface.co/facebook/mms-tts-hin), [MMS Telugu](https://huggingface.co/facebook/mms-tts-tel), [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/).
- The other three Hindi clips and all four Telugu clips use Indic Tiny TTS by Sulabh Katiyar, generated locally with PyTorch 2.6.0. The dialogues alternate the male and female voices trained on AI4Bharat Rasa. The acoustic weights are CC BY 4.0. The inference code and Vocos weights are MIT. [Hindi voice](https://huggingface.co/sulabhkatiyar/indic-tiny-tts-hindi/blob/1fb1b108ee6ffb73ee74bd68b283ec13eb39e957/LICENSE.md), [Telugu voice](https://huggingface.co/sulabhkatiyar/indic-tiny-tts-telugu/blob/fb552545f06d76d7b5d6365827b69c0bda465767/LICENSE.md), [AI4Bharat Rasa](https://huggingface.co/datasets/ai4bharat/Rasa), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Local FFmpeg with LAME encoded all clips as mono 32 kbps MP3. The repository ships the generated audio and its original CallGuard scripts. Synthesis weights and tool binaries are used during generation.

## Telugu Whisper evaluation

The local Telugu evaluation used `vasista22/whisper-telugu-base`, a Telugu fine-tune of OpenAI Whisper Base released under Apache-2.0. The q8 conversion uses Optimum and ONNX Runtime. The checkpoint and converted weights are outside the repository. [Model card](https://huggingface.co/vasista22/whisper-telugu-base), [pinned source revision](https://huggingface.co/vasista22/whisper-telugu-base/tree/58520d69478a7ec42a6683c3f94fd5eab0b91366), [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0).

## Android

- Vosk Android `0.3.75` and the three model downloads use Apache-2.0. Model archives come directly from Alpha Cephei. [Vosk source and licence](https://github.com/alphacep/vosk-api/blob/master/COPYING) · [Vosk model catalog](https://alphacephei.com/vosk/models)
- Java Native Access `5.18.1` provides Vosk’s native binding. JNA is dual-licensed under LGPL-2.1-or-later and Apache-2.0. AndroidX JavaScriptEngine `1.1.1` uses Apache-2.0. [JNA source and licences](https://github.com/java-native-access/jna/tree/5.18.1) · [AndroidX JavaScriptEngine](https://developer.android.com/jetpack/androidx/releases/javascriptengine) · [Apache-2.0 text](https://www.apache.org/licenses/LICENSE-2.0)
- Native practice reuses `hi-parcel.mp3` and `te-otp.mp3`. The Android-only English sample was synthesized with eSpeak NG `en-in+f3` at 132 words per minute and encoded as a mono MP3. Its synthetic line is “Hello. I need to check your account. Please tell me your password. I need your password now. Tell me your password.”
