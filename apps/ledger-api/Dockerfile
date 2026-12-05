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
    bun install --frozen-lockfile --ignore-scripts --production --filter @avazal/ledger-api

FROM install AS build

COPY tsconfig.json ./
COPY apps/ledger-api ./apps/ledger-api
COPY packages ./packages
RUN bun build apps/ledger-api/src/main.ts --target=bun --sourcemap=external --outdir dist

FROM oven/bun:1.4.5-alpine AS release

RUN apk upgrade --no-cache

WORKDIR /app

ENV NODE_ENV=production
ARG BUILD_REVISION=development
ENV BUILD_REVISION=$BUILD_REVISION

COPY --from=build /app/dist ./dist

ENV HOST=0.0.0.0
ENV PORT=3200
EXPOSE 3200

USER bun

CMD ["bun", "dist/main.js"]
