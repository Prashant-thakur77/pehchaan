# syntax=docker/dockerfile:1
# Three stages: build the web app, fetch the speech models, then a slim CPU runtime.

FROM node:20-slim AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

FROM python:3.11-slim AS models
ARG FEATURES=wavlm
ARG COMPARE_ASR=0
ARG TTS=piper
RUN pip install --no-cache-dir huggingface_hub==0.27.0
RUN mkdir -p /models && if [ "$FEATURES" = "wavlm" ]; then \
      python -c "from huggingface_hub import snapshot_download as d; d('microsoft/wavlm-base-plus', local_dir='/models/wavlm-base-plus', allow_patterns=['*.json','pytorch_model.bin'])"; \
    fi
RUN if [ "$COMPARE_ASR" = "1" ]; then \
      python -c "from huggingface_hub import snapshot_download as d; d('openai/whisper-small', local_dir='/models/whisper-small', allow_patterns=['*.json','*.txt','model.safetensors'])"; \
    fi
RUN if [ "$TTS" = "piper" ]; then \
      python -c "from huggingface_hub import snapshot_download as d; d('rhasspy/piper-voices', local_dir='/tmp/pv', allow_patterns=['hi/hi_IN/priyamvada/medium/*.onnx*'])" \
      && mkdir -p /models/piper && cp /tmp/pv/hi/hi_IN/priyamvada/medium/*.onnx* /models/piper/ && rm -rf /tmp/pv; \
    fi

FROM python:3.11-slim AS runtime
ARG FEATURES=wavlm
ARG COMPARE_ASR=0
ARG TTS=piper
RUN apt-get update && apt-get install -y --no-install-recommends curl && rm -rf /var/lib/apt/lists/*
WORKDIR /srv/backend
COPY backend/requirements.txt backend/requirements-dev.txt ./
RUN if [ "$FEATURES" = "wavlm" ] || [ "$COMPARE_ASR" = "1" ]; then \
      pip install --no-cache-dir torch==2.5.1 --index-url https://download.pytorch.org/whl/cpu; \
    fi \
 && pip install --no-cache-dir -r requirements.txt -r requirements-dev.txt \
 && if [ "$TTS" = "piper" ]; then pip install --no-cache-dir piper-tts==1.8.0; fi
COPY --from=models /models /models
COPY backend/ ./
COPY eval/ /srv/eval/
COPY --from=web /web/dist ./app/static
ENV PYTHONUNBUFFERED=1 \
    TRANSFORMERS_OFFLINE=1 \
    HF_HUB_OFFLINE=1 \
    NUMBA_CACHE_DIR=/tmp/numba \
    PORT=3000 \
    DATA_DIR=/data \
    MODEL_DIR=/models \
    FEATURES=${FEATURES} \
    COMPARE_ASR=${COMPARE_ASR} \
    TTS=${TTS} \
    RESULTS_PATH=/srv/eval/results.json
RUN mkdir -p /data
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --start-period=60s --retries=5 \
  CMD curl -fs "http://localhost:${PORT}/api/health" || exit 1
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT}"]
