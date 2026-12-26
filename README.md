# Flemish voice

The Flemish voice of the holographic head: a test page that runs the voice in the browser, and a small speech server so the head in Claude can use the voice too.

## The test page

A small page to hear the Flemish voice of the holographic head on a phone or laptop. The voice is Piper voice "rdh", a free neural voice of a Flemish man. It runs entirely in the browser: the text never leaves the device. The first visit downloads about 78 MB; after that the voice comes from the browser's cache.

Open it at the GitHub Pages address of this repository. Type Dutch text and tap **Speak**. **Speed** and **Deeper** change the pace and the pitch. The tiles show how long it took to the first word, how long the phone works for each second of speech (below 1 means it keeps up while talking), and how long the voice took to load.

## The speech server (for the head in Claude)

Claude's artifacts can't load the voice's files, so the head gets the voice from a small speech server instead. The server runs the same voice and is added in Claude as a **custom connector**. The head sends it each sentence and plays the audio it gets back, with its lips following the sound.

- `server/app.py`: an MCP server over HTTP with one tool, `speak(text, speed)`. It returns the audio as a base64 WAV file. Every request must carry your secret, `VOICE_TOKEN`: either as the header `Authorization: Bearer <secret>`, or as `?key=<secret>` at the end of the address. Without a secret, the server doesn't start.
- `server/Dockerfile`: the image. GitHub builds it by itself (`.github/workflows/docker.yml`) and keeps it at `ghcr.io/rikkies7/flemish-voice:latest`.
- `docker-compose.yml`: runs that ready-made image on port 8790. `docker-compose.build.yml` builds it from these files instead.

### On a Synology NAS (DS920+), behind your own domain

The NAS runs the ready-made image. Your domain gives it an HTTPS address on an unusual port, for example `https://voice.duysters-veksler.com:47391`. Claude connects to that address from Anthropic's cloud.

1. **Start the container.** In Container Manager, go to **Project → Create**. Name it `flemish-voice`, choose an empty folder such as `docker/flemish-voice`, and pick **Create docker-compose.yml**. Paste the contents of `docker-compose.yml` from this repository. Replace `put-your-own-long-secret-here` with your own secret: a long random password, at least 16 characters, for example from your password manager. Then **Next → Done**. Container Manager downloads the image (about 300 MB) and starts it.
2. **Check it at home.** Open `http://<nas-ip>:8790/health`. It should say `ok`.
3. **Point a name at your home.** At the company that manages the DNS of duysters-veksler.com, add `voice.duysters-veksler.com`:
   - as a **CNAME** to your Synology DDNS name (for example `yourname.synology.me`, from **Control Panel → External Access → DDNS**), so it follows your home address when that changes;
   - or as an **A record** with your home's public IP address, if that address never changes.
4. **Certificate.** Under **Control Panel → Security → Certificate → Add**, choose *Get a certificate from Let's Encrypt* for `voice.duysters-veksler.com`. Let's Encrypt checks the name over port 80, so forward port 80 to the NAS while you do this. The NAS renews the certificate the same way every few months. If you already have a certificate for the domain, you can import it there instead.
5. **Reverse proxy on your custom port.** Under **Control Panel → Login Portal → Advanced → Reverse Proxy → Create**:
   - **Source:** protocol HTTPS, hostname `voice.duysters-veksler.com`, port `47391` (or any unusual port you like).
   - **Destination:** protocol HTTP, hostname `localhost`, port `8790`.
   - Then under **Security → Certificate → Settings**, choose the new certificate for this rule.
6. **Router.** Forward TCP port `47391` from outside to the NAS, port `47391`. Leave the DSM ports (5000/5001) closed.
7. **Check it from outside.** On your phone without Wi-Fi, open `https://voice.duysters-veksler.com:47391/health`. It should say `ok`.
8. **Add it in Claude.** Go to **Customize → Connectors → Add → Custom → Web**. Name it exactly **Flemish Voice**. The address is `https://voice.duysters-veksler.com:47391/mcp?key=<your secret>`. If Claude offers a field for a bearer token or API key, you can enter the secret there and leave `?key=` off. If Claude doesn't accept the custom port, use port 443 in steps 5 to 8 instead.
9. **Use it in the head.** Reload the head. Under **Voices → Dutch**, "Flemish man (rdh)" now says *from your speech server · ready*, and the DUTCH line in the HUD says FLEMISH (SERVER).

**If the domain's website runs at a web host** that can act as a proxy, you can skip steps 3 to 6. Let the web host send `https://www.duysters-veksler.com/voice/` to your NAS: your DDNS name, with a port forwarded to 8790, preferably over HTTPS. Claude then uses `https://www.duysters-veksler.com/voice/mcp?key=<your secret>`.

**Updates:** when the image changes, Container Manager shows an update for it under **Image**. Take the update there, then restart the project.

Keep the secret to yourself: anyone with it can use your server.

## Files

- `index.html`: the page.
- `server/`, `docker-compose.yml`, `docker-compose.build.yml`, `.github/workflows/docker.yml`: the speech server and its image (see above).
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
