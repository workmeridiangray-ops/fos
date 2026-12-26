FROM python:3.12-slim AS builder
RUN apt-get update && apt-get install -y --no-install-recommends build-essential && rm -rf /var/lib/apt/lists/*
WORKDIR /build
COPY chart-service/requirements.txt ./
RUN pip wheel --no-cache-dir --wheel-dir /wheels -r requirements.txt && pip wheel --no-cache-dir --wheel-dir /wheels "psycopg[binary]==3.3.11" "cryptography==50.0.1"

FROM python:3.12-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PORT=8080 CHART_MAX_JOBS=1
COPY --from=builder /wheels /wheels
COPY chart-service/requirements.txt ./
RUN pip install --no-cache-dir --no-index --find-links=/wheels -r requirements.txt && pip install --no-cache-dir --no-index --find-links=/wheels "psycopg[binary]==3.3.11" "cryptography==50.0.1" && rm -rf /wheels && useradd --create-home --uid 10001 chart
COPY LICENSE THIRD_PARTY_NOTICES.md ./
COPY chart-service ./chart-service
COPY public ./public
COPY kundli-app ./kundli-app
USER chart
EXPOSE 8080
CMD ["sh", "-c", "exec uvicorn server:app --app-dir kundli-app --host 0.0.0.0 --port ${PORT:-8080} --no-access-log"]
