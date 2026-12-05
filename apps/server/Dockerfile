FROM oven/bun:1.4.5-alpine AS manifests

WORKDIR /app

COPY package.json bun.lock ./
COPY patches ./patches
COPY apps ./apps
COPY packages ./packages
RUN find apps packages -type f ! -name package.json -delete \
    && find apps packages -depth -type d -empty -delete

FROM oven/bun:1.4.5-alpine AS install

WORKDIR /app

COPY --from=manifests /app ./
RUN --mount=type=cache,target=/root/.bun/install/cache \
    bun install --frozen-lockfile --ignore-scripts --production --filter @avazal/server \
    || bun install --frozen-lockfile --ignore-scripts --production --filter @avazal/server

FROM install AS build

COPY tsconfig.json ./
COPY apps/server ./apps/server
COPY apps/ledger-api ./apps/ledger-api
COPY packages ./packages
RUN bun build apps/server/src/server.ts --target=bun --sourcemap=external \
      --external tiktoken --outdir dist \
    && mkdir -p dist/node_modules \
    && cp -RL node_modules/.bun/tiktoken@*/node_modules/tiktoken dist/node_modules/ \
    && cp -R packages/fixtures/assets assets

FROM oven/bun:1.4.5-alpine AS release

RUN apk upgrade --no-cache

WORKDIR /app

ENV NODE_ENV=production
ARG BUILD_REVISION=development
ENV BUILD_REVISION=$BUILD_REVISION

COPY --from=build /app/dist ./dist
COPY --from=build /app/assets ./assets

ENV HOST=0.0.0.0
ENV PORT=3003
ENV BUN_JSC_forceRAMSize=1610612736
ENV MEMORY_SHED_MB=1700
EXPOSE 3003

USER bun

CMD ["bun", "--smol", "dist/server.js"]
