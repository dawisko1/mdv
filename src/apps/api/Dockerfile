# syntax=docker/dockerfile:1.7
#
# API image.
#
# The build produces a single bundled file, so the runtime image carries no
# node_modules at all — and nothing from the desktop or the web app, which is
# the isolation ADR 011 asks for.

# ---------------------------------------------------------------------------
# Dependencies — cached until a manifest changes
# ---------------------------------------------------------------------------
FROM node:22-alpine AS deps
WORKDIR /repo

COPY package.json package-lock.json ./
COPY src/apps/api/package.json ./src/apps/api/
COPY src/apps/api_docs/package.json ./src/apps/api_docs/
COPY src/apps/desktop/package.json ./src/apps/desktop/
COPY src/apps/docs/package.json ./src/apps/docs/
COPY src/apps/mobile/package.json ./src/apps/mobile/
COPY src/apps/storybook/package.json ./src/apps/storybook/
COPY src/apps/web/package.json ./src/apps/web/
COPY src/packages/common/package.json ./src/packages/common/
COPY src/packages/config/package.json ./src/packages/config/
COPY src/packages/ioc/package.json ./src/packages/ioc/
COPY src/packages/sdk/package.json ./src/packages/sdk/
COPY src/packages/ui/package.json ./src/packages/ui/
COPY src/packages/workbench/package.json ./src/packages/workbench/
COPY src/domains/api/package.json ./src/domains/api/
COPY src/domains/editor/package.json ./src/domains/editor/
COPY src/domains/link-viewer/package.json ./src/domains/link-viewer/
COPY src/domains/workspace/package.json ./src/domains/workspace/
COPY src/database/package.json ./src/database/
COPY src/config/package.json ./src/config/

# --ignore-scripts keeps Electron and the native SQLite build out of a server
# image that will never load either.
RUN npm ci --ignore-scripts

# ---------------------------------------------------------------------------
# Build — TSOA generation followed by the bundle
# ---------------------------------------------------------------------------
FROM deps AS builder
WORKDIR /repo
COPY tsconfig.base.json tsconfig.json ./
COPY src ./src
RUN npm run build --workspace=@xmled/api

# ---------------------------------------------------------------------------
# Runtime
# ---------------------------------------------------------------------------
FROM node:22-alpine AS runner
ENV NODE_ENV=production
ENV API_HOST=0.0.0.0
ENV API_PORT=4000
WORKDIR /app

COPY --from=builder /repo/dist/builds/api/0.1.0/server.js ./server.js

USER node
EXPOSE 4000

HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.API_PORT||4000)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
