# Build from the repo root:  docker build -f ai-server/Dockerfile -t swarasahayi-ai .
FROM python:3.11-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg git libsndfile1 \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY ai-server/requirements.txt ai-server/requirements-models.txt ./
RUN pip install --no-cache-dir -r requirements.txt
# Real models (large). Set BUILD_MODELS=0 to build a small image that only runs with FAKE_MODELS=1.
ARG BUILD_MODELS=1
RUN if [ "$BUILD_MODELS" = "1" ]; then pip install --no-cache-dir -r requirements-models.txt; fi
COPY ai-server/app ./app
COPY src/data/phrasebank.json ./data/phrasebank.json
ENV PHRASEBANK_PATH=/app/data/phrasebank.json HF_HOME=/models
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
