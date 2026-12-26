# Flemish voice

The Flemish voice of the holographic head: a test page that runs the voice in the browser, and a small speech server so the head in Claude can use the voice too.

## The test page

A small page to hear the Flemish voice of the holographic head on a phone or laptop. The voice is Piper voice "rdh", a free neural voice of a Flemish man. It runs entirely in the browser: the text never leaves the device. The first visit downloads about 78 MB; after that the voice comes from the browser's cache.

Open it at the GitHub Pages address of this repository. Type Dutch text and tap **Speak**. **Speed** and **Deeper** change the pace and the pitch. The tiles show how long it took to the first word, how long the phone works for each second of speech (below 1 means it keeps up while talking), and how long the voice took to load.

## The speech server (for the head in Claude)

Claude's artifacts can't load the voice's files, so the head gets the voice from a small speech server instead. The server runs the same voice and is added in Claude as a **custom connector**. The head sends it each sentence and plays the audio it gets back, with its lips following the sound.

- `server/app.py`: an MCP server over HTTP with one tool, `speak(text, speed)`. It returns the audio as a base64 WAV file. Every request must carry your secret, `VOICE_TOKEN`: either as the header `Authorization: Bearer <secret>`, or as `?key=<secret>` at the end of the address. Without a secret, the server doesn't start.
- `server/Dockerfile` and `docker-compose.yml`: build it and run it in Docker, on port 8790.

### On a Synology NAS (for example a DS920+)

1. **Get the files onto the NAS.** On GitHub, use **Code → Download ZIP**. Unpack it with File Station into a folder such as `docker/flemish-voice`. That folder should hold `docker-compose.yml`, `server/` and `voice/`.
2. **Start it in Container Manager.** Go to **Project → Create**, pick that folder, and keep its `docker-compose.yml`. In the editor, replace the value after `VOICE_TOKEN:` with your own secret: a long random password of at least 16 characters, for example from your password manager. Build and start the project. The first build downloads the Python packages and takes a few minutes.
3. **Check it.** On your home network, open `http://<nas-ip>:8790/health`. It should say `ok`.
4. **Make it reachable from the internet over HTTPS.** Claude connects from Anthropic's cloud, not from your phone. One way, with DSM itself:
   - **Address:** under **Control Panel → External Access → DDNS**, add a name such as `yourname.synology.me`.
   - **Certificate:** under **Control Panel → Security → Certificate**, add a Let's Encrypt certificate for `voice.yourname.synology.me`. A wildcard for `*.yourname.synology.me` also works.
   - **Reverse proxy:** under **Control Panel → Login Portal → Advanced → Reverse Proxy**, create a rule. The source is HTTPS, host `voice.yourname.synology.me`, port 443. The destination is HTTP, `localhost`, port 8790.
   - **Router:** on your router, forward TCP port 443 to the NAS.
   - **Check:** `https://voice.yourname.synology.me/health` should now say `ok` from outside your home too, for example on the phone without Wi-Fi.

   Without opening a port: Tailscale Funnel, from the Tailscale package for Synology, also gives the NAS a public HTTPS address.
5. **Add it in Claude.** Go to **Customize → Connectors → Add → Custom → Web**. Name it exactly **Flemish Voice**. The address is `https://voice.yourname.synology.me/mcp?key=<your secret>`. If Claude offers a field for a bearer token or API key, you can enter the secret there and leave `?key=` off.
6. **Use it in the head.** Reload the head. Under **Voices → Dutch**, "Flemish man (rdh)" now says *from your speech server · ready*. The DUTCH line in the HUD says FLEMISH (SERVER).

Keep the secret to yourself: anyone with it can use your server.

## Files

- `index.html`: the page.
- `server/`: the speech server (see above).
- `piper-worker.js`: the engine of the test page, in a worker. It turns text into speech sounds (espeak-ng, Dutch) and then into audio (the voice model, with onnxruntime-web in WebAssembly). It is the same file as `app/js/speech/piper-worker.js` in the head's repository.
- `voice/`: the voice and its engine. These are made by `tools/fetch_voice.py` in the head's repository:
  - `rdh-1.bin`, `rdh-2.bin`, `rdh.json`: the model `nl_BE-rdh-medium`, split in two parts, and its settings.
  - `ort.js`, `ort.wasm`: onnxruntime-web 1.31.1, the WebAssembly build.
  - `phonemize.js`, `phonemize.wasm`, `phonemize.bin`: piper-phonemize with espeak-ng, from `@diffusionstudio/piper-wasm` 1.0.0. Its data is cut down to Dutch only, and the loader is turned into an ES module.

## Licences and sources

- Voice `nl_BE-rdh-medium`: from [rhasspy/piper-voices](https://huggingface.co/rhasspy/piper-voices) (MIT), trained on the dataset [r-dh/dutch-vl-tts](https://github.com/r-dh/dutch-vl-tts) (CC0 1.0). The copy here comes from the sherpa-onnx release [tts-models](https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models).
- [onnxruntime-web](https://github.com/microsoft/onnxruntime): MIT.
- [piper-phonemize](https://github.com/rhasspy/piper-phonemize) (MIT) with [espeak-ng](https://github.com/espeak-ng/espeak-ng) (GPL-3.0), built for WebAssembly in [diffusion-studio/piper-wasm](https://github.com/diffusion-studio/piper-wasm). `phonemize.wasm` and `phonemize.bin` contain espeak-ng and its data, and fall under GPL-3.0. Their source is at the links above.
- The page and the worker: written for this project.
