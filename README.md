# Avazal core

Avazal’s server, web and desktop apps, shared packages, and public developer docs.

## Setup

```sh
bun install
bun run db:migrate
bun dev
```

`bun dev` starts the API on `http://127.0.0.1:3003` and the web app on `http://localhost:3005`.

`bun run dev:desktop` starts the API, the desktop renderer on `http://localhost:3007` and the Avazal Dev app. It also starts the web app on `http://localhost:3005`, because Google OAuth callbacks and `BETTER_AUTH_URL` point there and the browser hand-off pages (`/desktop/sign-in`, `/desktop/return`) are served from it. When `AUTH_TRUSTED_ORIGINS` is unset, both local origins are trusted.

The checked-in `.env.example` is for Docker Postgres on port 5433. A local `.env.local` can point at another Postgres instance; it is ignored by Git.

### Test org

To use the app without a Google account, seed a test org and sign in as it:

```sh
bun run db:setup
bun run db:seed
echo "DEV_SANDBOX=true" >> .env.local
bun dev
```

`db:seed` creates `charlie@avazal.test` in the `Avazal Test` org with a sandbox mailbox full of sample mail. Running it again resets that org's mail to the canonical seed and touches nothing else. With `DEV_SANDBOX=true`, the landing page shows **Use test org** under sign in, which signs you in as the test user (seeding first if needed). Sandbox mailboxes never call Google: replies are recorded locally as sent mail. `DEV_SANDBOX` is off by default and ignored when `NODE_ENV=production`. Add seed cases in `apps/server/src/dev/seed/cases.ts`. `bun run db:seed <scenario>` reseeds the test org with a QA mailbox instead: `empty`, `three`, `categories`, `edge` (long, RTL, no subject, many participants, attachments, drafts), `bulk` (2,000 threads) or `mixed`.

## Developer docs

The API and MCP docs live in `apps/docs` and are served at https://docs.avazal.com. `bun run docs:generate` rebuilds the parts that come from code (the API reference, tool catalogue, scope, risk and id tables, and MCP config snippets), and `bun run test` fails when they are stale. Preview them with `bun run --cwd apps/docs preview`. A running server also serves its own live reference at `/v1/docs`.

## Tests

The pre-commit hook runs lint, typecheck, unused-code checks and unit tests. For browser, desktop and integration tests, use the [cloud E2E runbook](docs/development/cloud-e2e.md). Its hermetic runners can start private Postgres and AWS fakes without Docker.
