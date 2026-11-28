FROM oven/bun:1.3.14-alpine AS manifests

WORKDIR /app

COPY package.json bun.lock ./
COPY patches ./patches
COPY apps ./apps
COPY packages ./packages
RUN find apps packages -type f ! -name package.json -delete \
    && find apps packages -depth -type d -empty -delete

FROM oven/bun:1.3.14-alpine AS install

WORKDIR /app

COPY --from=manifests /app ./
RUN --mount=type=cache,target=/root/.bun/install/cache \
    bun install --frozen-lockfile --ignore-scripts --backend=copyfile \
    || bun install --frozen-lockfile --ignore-scripts --backend=copyfile

FROM oven/bun:1.3.14-alpine AS release

WORKDIR /app

ENV NODE_ENV=production
ARG BUILD_REVISION=development
ENV BUILD_REVISION=$BUILD_REVISION

COPY package.json bun.lock ./
COPY apps/server ./apps/server
COPY packages ./packages

COPY --from=install /app/node_modules ./node_modules
COPY --from=install /app/apps/server/node_modules ./apps/server/node_modules
COPY --from=install /app/packages ./packages-modules
RUN for dir in packages-modules/*/node_modules; do \
      [ -d "$dir" ] || continue; \
      name="$(basename "$(dirname "$dir")")"; \
      cp -R "$dir" "packages/$name/node_modules"; \
    done && rm -rf packages-modules

ENV HOST=0.0.0.0
ENV PORT=3003
EXPOSE 3003

USER bun

CMD ["bun", "run", "apps/server/src/server.ts"]
