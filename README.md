# Flemish voice test

A small page to hear the Flemish voice of the holographic head on a phone or laptop. The voice is Piper voice "rdh", a free neural voice of a Flemish man. It runs entirely in the browser: the text never leaves the device. The first visit downloads about 78 MB; after that the voice comes from the browser's cache.

Open it at the GitHub Pages address of this repository. Type Dutch text and tap **Speak**. **Speed** and **Deeper** change the pace and the pitch. The tiles show how long it took to the first word, how long the phone works for each second of speech (below 1 means it keeps up while talking), and how long the voice took to load.

## Files

- `index.html`: the page.
- `piper-worker.js`: the engine, in a worker. It turns text into speech sounds (espeak-ng, Dutch) and then into audio (the voice model, with onnxruntime-web in WebAssembly). It is the same file as `app/js/speech/piper-worker.js` in the head's repository.
- `voice/`: the voice and its engine. These are made by `tools/fetch_voice.py` in the head's repository:
  - `rdh-1.bin`, `rdh-2.bin`, `rdh.json`: the model `nl_BE-rdh-medium`, split in two parts, and its settings.
  - `ort.js`, `ort.wasm`: onnxruntime-web 1.31.1, the WebAssembly build.
  - `phonemize.js`, `phonemize.wasm`, `phonemize.bin`: piper-phonemize with espeak-ng, from `@diffusionstudio/piper-wasm` 1.0.0. Its data is cut down to Dutch only, and the loader is turned into an ES module.

## Licences and sources

- Voice `nl_BE-rdh-medium`: from [rhasspy/piper-voices](https://huggingface.co/rhasspy/piper-voices) (MIT), trained on the dataset [r-dh/dutch-vl-tts](https://github.com/r-dh/dutch-vl-tts) (CC0 1.0). The copy here comes from the sherpa-onnx release [tts-models](https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models).
- [onnxruntime-web](https://github.com/microsoft/onnxruntime): MIT.
- [piper-phonemize](https://github.com/rhasspy/piper-phonemize) (MIT) with [espeak-ng](https://github.com/espeak-ng/espeak-ng) (GPL-3.0), built for WebAssembly in [diffusion-studio/piper-wasm](https://github.com/diffusion-studio/piper-wasm). `phonemize.wasm` and `phonemize.bin` contain espeak-ng and its data, and fall under GPL-3.0. Their source is at the links above.
- The page and the worker: written for this project.
