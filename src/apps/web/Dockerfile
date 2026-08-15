# syntax=docker/dockerfile:1.7
#
# Web image.
#
# A static bundle served by nginx, which also proxies /api to the API service
# so the browser talks to a single origin and needs no CORS exception.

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

RUN npm ci --ignore-scripts

FROM deps AS builder
WORKDIR /repo
ARG VITE_API_URL=/api
ENV VITE_API_URL=$VITE_API_URL
COPY tsconfig.base.json tsconfig.json ./
COPY src ./src
RUN npm run build --workspace=@xmled/web

FROM nginx:1.27-alpine AS runner
COPY src/apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /repo/dist/builds/web/0.1.0 /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=5 \
  CMD wget --quiet --spider http://127.0.0.1/ || exit 1
