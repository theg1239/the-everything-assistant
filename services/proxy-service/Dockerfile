FROM node:22-bookworm-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e
ENV NODE_ENV=production PORT=3001 MCP_ENABLED=false MCP_OAUTH_ENABLED=false
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY services/proxy-service/package*.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund && npm cache clean --force
COPY services/proxy-service/src/ ./src/
COPY services/proxy-service/public/ ./public/
COPY services/proxy-service/index.js hub-capabilities.json ./
COPY --chmod=0555 services/proxy-service/binary ./binary
COPY services/proxy-service/session/ ./session/
USER node
EXPOSE 3001
CMD ["node", "index.js"]
