// The Flemish voice's engine, away from the page so the head keeps moving smoothly: text -> sounds of speech (phonemes, by
// espeak-ng, Dutch) -> audio (the Piper voice "rdh", a VITS model run by onnxruntime-web in WebAssembly).
// Messages in:  {type: 'load', base} (base: the address of the voice files) and {type: 'say', id, text, rate}
// Messages out: {type: 'progress', got, total}, {type: 'ready', ms}, {type: 'failed', error}, {type: 'audio', id, pcm, sr, ms} or {type: 'audio', id, error}
// The files (made by tools/fetch_voice.py) are kept in the browser's cache after the first time.

const CACHE = 'holo-voice-rdh-1';
let BASE = '', ort = null, cfg = null, session = null, phon = null, printed = [];

// a file's bytes, from the cache if it is there, else downloaded (with progress) and cached
async function bytes(name, size, onBytes) {
  const url = BASE + name;
  let cache = null;
  try { cache = await caches.open(CACHE); const hit = await cache.match(url); if (hit) { const b = await hit.arrayBuffer(); onBytes(b.byteLength); return b; } } catch (e) { cache = null; }
  const res = await fetch(url);
  if (!res.ok) throw new Error(name + ': ' + res.status);
  const reader = res.body.getReader(), chunks = []; let got = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; chunks.push(value); got += value.length; onBytes(value.length); }
  const out = new Uint8Array(got); let at = 0; for (const c of chunks) { out.set(c, at); at += c.length; }
  if (size && got !== size) throw new Error(name + ': got ' + got + ' of ' + size + ' bytes');
  if (cache) cache.put(url, new Response(out.slice().buffer, { headers: { 'content-type': 'application/octet-stream' } })).catch(() => {});
  return out.buffer;
}

async function load(base) {
  const t0 = performance.now();
  BASE = new URL(base, self.location.href).href;
  ort = await import(BASE + 'ort.js');
  const createPhonemizer = (await import(BASE + 'phonemize.js')).default;
  cfg = await (await fetch(BASE + 'rdh.json')).json();
  const sizes = cfg.parts, total = sizes.reduce((a, b) => a + b, 0) + 14.9e6;   // the model parts and the runtime (about 15 MB)
  let got = 0, last = 0;
  const tick = n => { got += n; const now = performance.now(); if (now - last > 200) { last = now; postMessage({ type: 'progress', got, total }); } };
  const [wasm, ...parts] = await Promise.all([bytes('ort.wasm', 0, tick), ...sizes.map((s, i) => bytes('rdh-' + (i + 1) + '.bin', s, tick))]);
  postMessage({ type: 'progress', got: total, total });
  ort.env.wasm.numThreads = 1; ort.env.wasm.proxy = false; ort.env.wasm.wasmBinary = wasm;
  const model = new Uint8Array(sizes.reduce((a, b) => a + b, 0)); let at = 0;
  for (const p of parts) { model.set(new Uint8Array(p), at); at += p.byteLength; }
  session = await ort.InferenceSession.create(model, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  phon = await createPhonemizer({
    print: s => printed.push(s), printErr: () => {},
    locateFile: f => BASE + (f.endsWith('.wasm') ? 'phonemize.wasm' : 'phonemize.bin'),
  });
  await synth('Hallo.', 1);   // the first run is slow: warm up
  postMessage({ type: 'ready', ms: Math.round(performance.now() - t0) });
}

// text (one sentence or a few) -> phoneme ids -> audio samples
function phonemes(text) {
  printed = [];
  phon.callMain(['-l', cfg.espeak.voice, '--input', JSON.stringify([{ text }]), '--espeak_data', '/espeak-ng-data']);
  const ids = []; for (const line of printed) { try { ids.push(...JSON.parse(line).phoneme_ids); } catch (e) {} }
  return ids;
}
async function synth(text, rate) {
  const ids = phonemes(text);
  if (ids.length < 3) return new Float32Array(0);
  const inf = cfg.inference;
  const out = await session.run({
    input: new ort.Tensor('int64', BigInt64Array.from(ids, BigInt), [1, ids.length]),
    input_lengths: new ort.Tensor('int64', BigInt64Array.from([BigInt(ids.length)]), [1]),
    scales: new ort.Tensor('float32', Float32Array.from([inf.noise_scale, inf.length_scale / Math.max(0.5, Math.min(2, rate || 1)), inf.noise_w]), [3]),
  });
  return out.output.data;
}

let busy = Promise.resolve();
self.onmessage = e => {
  const m = e.data;
  if (m.type === 'load') load(m.base).catch(err => postMessage({ type: 'failed', error: String(err && err.message || err) }));
  if (m.type === 'say') busy = busy.then(async () => {   // one at a time, in the order asked
    const t0 = performance.now();
    try { const pcm = Float32Array.from(await synth(m.text, m.rate)); postMessage({ type: 'audio', id: m.id, pcm, sr: cfg.audio.sample_rate, ms: performance.now() - t0 }, [pcm.buffer]); }
    catch (err) { postMessage({ type: 'audio', id: m.id, error: String(err && err.message || err) }); }
  });
};
