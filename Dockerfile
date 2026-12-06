# One container: the Next.js app (both apps and the API) and the Python engine worker, simulator and
# Sensor Bio sync, side by side. SQLite lives in /app/data (mount a disk there to keep it).
# One instance: the live change feed is in-process.
FROM node:24-bookworm-slim
COPY --from=ghcr.io/astral-sh/uv:0.8 /uv /usr/local/bin/uv
WORKDIR /app
ENV UV_PYTHON_INSTALL_DIR=/opt/python NEXT_TELEMETRY_DISABLED=1

COPY engine/requirements.txt engine/requirements.txt
RUN uv venv --python 3.12 .venv && uv pip install --python .venv/bin/python --no-cache -r engine/requirements.txt

COPY web/package.json web/package-lock.json web/
RUN cd web && npm ci --no-audit --no-fund

COPY . .
RUN cd web && npm run build

ENV NODE_ENV=production
CMD ["sh", "scripts/start-prod.sh"]
