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
COPY apps/admin ./apps/admin
COPY apps/server ./apps/server
COPY apps/ledger-api ./apps/ledger-api
COPY packages ./packages
RUN bun run --cwd apps/admin build \
    && bun build apps/server/src/server.ts --target=bun --sourcemap=external \
      --external tiktoken --outdir dist \
    && cp apps/admin/dist/admin.css dist/admin.css \
    && mkdir -p dist/node_modules \
    && cp -RL node_modules/.bun/tiktoken@*/node_modules/tiktoken dist/node_modules/ \
    && bun build apps/ledger-api/src/agent/eve-process.ts --target=bun \
      --outfile dist/agent-runner.js \
    && cp -R packages/fixtures/assets assets \
    && bun run --cwd apps/ledger-api agent:build \
    && mv apps/ledger-api/.output agent

FROM oven/bun:1.4.5-alpine AS infisical

ARG INFISICAL_VERSION=0.45.19
ARG INFISICAL_SHA256=e0838b649e3cbf61a991e6eac4d9877ecadcbdbf233e4b5e988a1e9063482848
RUN wget -qO /tmp/infisical.tar.gz \
      "https://github.com/Infisical/cli/releases/download/v${INFISICAL_VERSION}/cli_${INFISICAL_VERSION}_linux_amd64.tar.gz" \
    && echo "${INFISICAL_SHA256}  /tmp/infisical.tar.gz" | sha256sum -c - \
    && tar -xzf /tmp/infisical.tar.gz -C /usr/local/bin infisical

FROM oven/bun:1.4.5-alpine AS release

RUN apk upgrade --no-cache

WORKDIR /app

ENV NODE_ENV=production
ENV INFISICAL_DISABLE_UPDATE_CHECK=true
ARG BUILD_REVISION=development
ENV BUILD_REVISION=$BUILD_REVISION

COPY --from=infisical /usr/local/bin/infisical /usr/local/bin/infisical
COPY .infisical.json apps/server/infisical-run.sh ./
COPY --from=build /app/dist ./dist
COPY --from=build /app/assets ./assets
COPY --from=build /app/agent ./agent

ENV LEDGER_AGENT_BUNDLE=/app/agent/server/index.mjs
ENV LEDGER_AGENT_RUNNER=/app/dist/agent-runner.js

ENV HOST=0.0.0.0
ENV PORT=3003
ENV BUN_JSC_forceRAMSize=1610612736
ENV MEMORY_SHED_MB=1700
EXPOSE 3003

USER bun

CMD ["sh", "infisical-run.sh", "bun", "--smol", "dist/server.js"]
