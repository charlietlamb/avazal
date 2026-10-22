FROM oven/bun:1.3.14-alpine AS install

WORKDIR /app

COPY package.json bun.lock ./
COPY apps/docs/package.json ./apps/docs/
COPY apps/server/package.json ./apps/server/
COPY apps/web/package.json ./apps/web/
COPY packages/ai/package.json ./packages/ai/
COPY packages/auth/package.json ./packages/auth/
COPY packages/billing/package.json ./packages/billing/
COPY packages/calendar/package.json ./packages/calendar/
COPY packages/contacts/package.json ./packages/contacts/
COPY packages/db/package.json ./packages/db/
COPY packages/deliverability/package.json ./packages/deliverability/
COPY packages/email/package.json ./packages/email/
COPY packages/gmail/package.json ./packages/gmail/
COPY packages/gmail-fake/package.json ./packages/gmail-fake/
COPY packages/google-sync/package.json ./packages/google-sync/
COPY packages/ids/package.json ./packages/ids/
COPY packages/jobs/package.json ./packages/jobs/
COPY packages/mail/package.json ./packages/mail/
COPY packages/scheduling/package.json ./packages/scheduling/
COPY packages/schema/package.json ./packages/schema/
COPY packages/testing/package.json ./packages/testing/
COPY packages/ui/package.json ./packages/ui/
RUN bun install --frozen-lockfile --ignore-scripts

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
