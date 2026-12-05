# Avazal

This repository contains Avazal Workspace (web, desktop, and API) and the Ledger MVP. The current Workspace web app owns the signed-in root, and Ledger has a separate web app in this checkout. The [Ledger plan](docs/ledger/plan.md) moves both surfaces into one web app, with Ledger at `/` and Workspace at `/w`. The Workspace and Ledger APIs remain separate.

## Setup

```sh
bun install
bun run db:migrate
bun dev
```

`bun dev` starts the API on `http://127.0.0.1:3003` and the web app on `http://localhost:3005`.

`bun run dev:desktop` starts the API, the desktop renderer on `http://localhost:3007` and the Avazal Dev app. It also starts the web app on `http://localhost:3005`, because Google OAuth callbacks and `BETTER_AUTH_URL` point there and the browser hand-off pages (`/desktop/sign-in`, `/desktop/return`) are served from it. When `AUTH_TRUSTED_ORIGINS` is unset, both local origins are trusted. Each entry is an exact origin as a browser sends it, such as `http://localhost:3005`: lower case, no trailing slash, no path and no wildcard. The ledger data proxy at `/api/ledger/v1/*` reads the same list and, when it is unset, trusts only `https://www.avazal.com`.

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

## Packages

- `@avazal/schema` — shared wire contracts
- `@avazal/db` — Drizzle schema, migrations, and Postgres client
- `@avazal/auth` — Better Auth with organizations and OAuth
- `@avazal/email` — Resend-backed email with a local no-provider fallback
- `@avazal/ui` — shared React components
- `@avazal/fakes` — in-memory Gmail and Slack API servers for tests
- `@avazal/testing` — integration harness: `TestDatabase`, `TestQueue`, `PubSubSigner`, and `it.layer`

## Tests

`bun run test` runs unit tests. `bun run test:integration` runs the integration tests against isolated databases and queues and checks for leaks. The test helpers can start private Postgres and moto; a Compose stack is also supported. See the [cloud E2E runbook](docs/development/cloud-e2e.md) for tooling and setup.

`bun run test:e2e` runs the Playwright suite against a throwaway Workspace stack. The stack chooses free ports for the API and web app, enables the dev sandbox, and tears down after the run. Override the ports with `E2E_SERVER_PORT` and `E2E_WEB_PORT`, or keep the test database with `E2E_KEEP_DB=1 E2E_RUN=<name>`. Pass Playwright arguments directly, for example `bun run test:e2e 01-sign-in.spec.ts --workers=1`.

The layout specs (`10-layout-shift` to `13-perf-budgets`) guard against layout shift and slow transitions. They record `layout-shift` entries and fail on any score above 0, hold API responses so skeletons can be compared box for box with the loaded page, track element positions every animation frame through thread open and message expand, and check render budgets. The budgets are 1.5 times the baselines measured against `vite dev`, which runs about three times slower than a production build.

The comparison suite renders every email in the seeded corpus (`apps/server/src/dev/seed/cases/rendering-*.ts`). It checks the visible lines, read from layout and not `innerText`, against `apps/web/e2e/golden/<email>.txt`. Light and dark screenshots for a few key emails live in `apps/web/e2e/visual`. They are recorded on macOS, so the visual spec skips on other platforms unless `E2E_VISUAL=1`. After an intended change, run with `-- --update-snapshots` and review the golden diff before committing it.

## Apps

- `apps/server` — Effect HTTP server with health and authentication routes
- `apps/web` — TanStack Start dashboard shell and landing page

The cstack skills live in `.agents/skills` and `.claude/skills`.
