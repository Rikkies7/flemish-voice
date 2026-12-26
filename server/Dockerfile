# The Flemish Voice speech server. Build from the repository's top folder (docker-compose.yml does this):
#   docker compose up -d --build
FROM python:3.12-slim
WORKDIR /app
RUN pip install --no-cache-dir "mcp>=1.20,<2" "piper-tts==1.9.2" "uvicorn>=0.30"
# the voice: the two parts of the model in voice/ put back together, with its settings
COPY voice/rdh-1.bin voice/rdh-2.bin voice/rdh.json /tmp/v/
RUN cat /tmp/v/rdh-1.bin /tmp/v/rdh-2.bin > /app/rdh.onnx && cp /tmp/v/rdh.json /app/rdh.onnx.json && rm -rf /tmp/v
COPY server/app.py /app/app.py
ENV VOICE_MODEL=/app/rdh.onnx PORT=8000 PYTHONUNBUFFERED=1
EXPOSE 8000
HEALTHCHECK --interval=60s --timeout=5s CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health')"
CMD ["python", "/app/app.py"]
