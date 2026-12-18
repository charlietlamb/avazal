FROM oven/bun:1.4.5 AS bun
FROM node:22-bookworm-slim AS dependencies
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app
COPY package.json bun.lock ./
COPY patches patches
COPY apps apps
COPY packages packages
RUN --mount=type=cache,target=/root/.bun/install/cache \
    bun install --frozen-lockfile --ignore-scripts \
      --filter @avazal/server --filter @avazal/web --filter @avazal/db --filter @avazal/ledger

FROM dependencies AS web-build
COPY tsconfig.json ./
WORKDIR /app/apps/web
ENV NITRO_PRESET=node-server VITE_LEDGER_API_URL=/api/ledger
RUN bun run build && test -f .output/server/index.mjs

FROM node:22-bookworm-slim AS web
WORKDIR /app
COPY --from=web-build /app/apps/web/.output ./
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3005
USER node
CMD ["node", "server/index.mjs"]

FROM dependencies AS api
COPY tsconfig.json ./
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3003
USER node
CMD ["bun", "--smol", "apps/server/src/server.ts"]
