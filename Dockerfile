# One container: the Next.js app and the Python engine side by side, exactly as on the laptop.
# One instance only: her phone and the care team share live state held by this one process.
FROM node:22-bookworm-slim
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
