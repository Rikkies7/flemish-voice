"""Flemish Voice: a small MCP server that speaks Dutch in the Piper voice "rdh" (a Flemish man) and sends back the audio.

It is made for the holographic head: add it in Claude as a custom connector named "Flemish Voice", and the head sends it each
sentence and plays the audio it gets back, with its lips following the sound.

Tool:   speak(text, speed=1.0) -> JSON {"mimeType": "audio/wav", "sampleRate": 22050, "seconds": ..., "audio": "<base64 WAV>"}
HTTP:   POST /mcp  (MCP over streamable HTTP, stateless, JSON responses)
        GET  /health  -> "ok"
Secret: set VOICE_TOKEN. Every MCP request must carry it, as the header "Authorization: Bearer <token>" or as ?key=<token>
        at the end of the URL. Without VOICE_TOKEN the server refuses to start, so it is never open to anyone by mistake.
"""
import base64, hmac, io, os, threading, time, wave

import anyio
import numpy as np
import uvicorn
from mcp.server.fastmcp import FastMCP
from mcp.server.transport_security import TransportSecuritySettings
from piper import PiperVoice, SynthesisConfig
from starlette.responses import JSONResponse, PlainTextResponse

MODEL = os.environ.get("VOICE_MODEL", "/app/rdh.onnx")
TOKEN = os.environ.get("VOICE_TOKEN", "")
PORT = int(os.environ.get("PORT", "8000"))
MAX_CHARS = 600

voice = PiperVoice.load(MODEL)
lock = threading.Lock()   # one sentence at a time: each uses all the cores it can


def synth(text: str, speed: float) -> tuple[bytes, float]:
    speed = min(1.6, max(0.6, float(speed or 1)))
    cfg = SynthesisConfig(length_scale=1 / speed)
    with lock:
        parts = [c.audio_float_array for c in voice.synthesize(text, cfg)]
    pcm = np.concatenate(parts) if parts else np.zeros(1, np.float32)
    pcm16 = (np.clip(pcm, -1, 1) * 32767).astype("<i2").tobytes()
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(voice.config.sample_rate); w.writeframes(pcm16)
    return buf.getvalue(), len(pcm) / voice.config.sample_rate


mcp = FastMCP(
    "Flemish Voice",
    instructions="Speaks Dutch text in a Flemish man's voice (Piper voice rdh) and returns the audio as a base64 WAV file.",
    stateless_http=True, json_response=True,
    transport_security=TransportSecuritySettings(enable_dns_rebinding_protection=False),   # the secret protects it instead
)


@mcp.tool()
async def speak(text: str, speed: float = 1.0) -> dict:
    """Say Dutch text (up to 600 characters, best one or a few sentences) in a Flemish man's voice.
    speed: 1 is the normal pace (0.6 to 1.6). Returns {mimeType, sampleRate, seconds, ms, audio}: audio is a base64 WAV file
    (16-bit mono)."""
    text = " ".join(str(text or "").split())[:MAX_CHARS]
    if not text:
        raise ValueError("text is empty")
    t0 = time.perf_counter()
    data, seconds = await anyio.to_thread.run_sync(synth, text, speed)
    return {"mimeType": "audio/wav", "sampleRate": voice.config.sample_rate, "seconds": round(seconds, 3),
            "ms": round((time.perf_counter() - t0) * 1000), "audio": base64.b64encode(data).decode("ascii")}


@mcp.custom_route("/health", methods=["GET"])
async def health(request):
    return PlainTextResponse("ok")


app = mcp.streamable_http_app()


class NeedsSecret:
    """Lets a request in only with the secret (the health check excepted)."""

    def __init__(self, inner):
        self.inner = inner

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http" and scope.get("path") != "/health":
            headers = {k.decode().lower(): v.decode() for k, v in scope.get("headers", [])}
            given = headers.get("authorization", "")
            given = given[7:] if given.lower().startswith("bearer ") else ""
            if not given:
                for part in scope.get("query_string", b"").decode().split("&"):
                    if part.startswith("key="):
                        given = part[4:]
            if not (given and hmac.compare_digest(given, TOKEN)):
                await JSONResponse({"error": "a valid secret is needed"}, status_code=401)(scope, receive, send)
                return
        await self.inner(scope, receive, send)


if __name__ == "__main__":
    if TOKEN.startswith("put-your-own"):
        raise SystemExit("Replace put-your-own-long-secret-here after VOICE_TOKEN with your own secret (see the README).")
    if len(TOKEN) < 16:
        raise SystemExit("Set VOICE_TOKEN to a secret of at least 16 characters (see the README).")
    synth("Hallo.", 1)   # the first sentence is slow: warm up before taking requests
    uvicorn.run(NeedsSecret(app), host="0.0.0.0", port=PORT, proxy_headers=True, forwarded_allow_ips="*")
