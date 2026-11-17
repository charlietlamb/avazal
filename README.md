# Avazal core

A clean Avazal platform scaffold. It contains the shared database, authentication, organizations, email, typed API boundary, dashboard shell, and landing page.

## Setup

```sh
bun install
bun run db:migrate
bun dev
```

`bun dev` starts the API on `http://127.0.0.1:3003` and the web app on `http://localhost:3005`.

`bun run dev:desktop` starts the API, the desktop renderer on `http://localhost:3007` and the Avazal Dev app. It also starts the web app on `http://localhost:3005`, because Google OAuth callbacks and `BETTER_AUTH_URL` point there and the browser hand-off pages (`/desktop/sign-in`, `/desktop/return`) are served from it. The server's dev launcher supplies local auth origins and Gmail push settings when unset; explicit environment values take precedence.

The checked-in `.env.example` is for Docker Postgres on port 5433. A local `.env.local` can point at another Postgres instance; it is ignored by Git.

Outside the dev launcher, the server requires `NODE_ENV` (`development`, `test` or `production`), `BETTER_AUTH_URL`, `AUTH_TRUSTED_ORIGINS`, `GMAIL_PUSH_AUDIENCE` and `GMAIL_PUSH_SERVICE_ACCOUNT`. Auth origins are a nonempty comma-separated list. Production deployments must set these to their deployed web origins and Gmail Pub/Sub push identity; do not copy the local `.env.example` into production. The server Docker image already sets `NODE_ENV=production`.

### Test org

To use the app without a Google account, seed a test org and sign in as it:

```sh
bun run db:setup
bun run db:seed
echo "DEV_SANDBOX=true" >> .env.local
bun dev
```

`db:seed` creates `charlie@avazal.test` in the `Avazal Test` org with a sandbox mailbox full of sample mail. Running it again resets that org's mail to the canonical seed and touches nothing else. With `DEV_SANDBOX=true`, the landing page shows **Use test org** under sign in, which signs you in as the test user (seeding first if needed). Sandbox mailboxes never call Google: replies are recorded locally as sent mail. `DEV_SANDBOX` is off by default and ignored when `NODE_ENV=production`. Add seed cases in `apps/server/src/dev/seed/cases.ts`. `bun run db:seed <scenario>` reseeds the test org with a QA mailbox instead: `empty`, `three`, `categories`, `edge` (long, RTL, no subject, many participants, attachments, drafts), `bulk` (2,000 threads) or `mixed`.

## Packages

- `@avazal/schema` — shared wire contracts
- `@avazal/db` — Drizzle schema, migrations, and Postgres client
- `@avazal/auth` — Better Auth with organizations and OAuth
- `@avazal/email` — Resend-backed email with a local no-provider fallback
- `@avazal/ui` — shared React components
- `@avazal/fakes` — in-memory Gmail and Slack API servers for tests
- `@avazal/testing` — integration harness: `TestDatabase`, `TestQueue`, `PubSubSigner`, and `it.layer`

## Tests

`bun run test` runs unit tests. `bun run test:integration` starts Postgres and LocalStack from `docker-compose.yml`, runs every `*.integration.test.ts` file, and fails if any test database or queue is left behind.

`bun run test:e2e` runs the Playwright suite in `apps/web/e2e` against a throwaway stack. `stack.sh` creates its own database and queues, starts the server on 127.0.0.1:3073 and the web app on 127.0.0.1:3075 with the dev sandbox on, signs in with "Use test org", and tears everything down afterwards. It needs Postgres and LocalStack running (`bun run db:up`) plus `psql` and the AWS CLI. Override the ports with `E2E_SERVER_PORT` and `E2E_WEB_PORT`, and keep the database with `E2E_KEEP_DB=1 E2E_RUN=<name>`. Pass Playwright flags after `--`, for example `bun run test:e2e -- specs/03-comparison.spec.ts`.

The layout specs (`10-layout-shift` to `13-perf-budgets`) guard against layout shift and slow transitions. They record `layout-shift` entries and fail on any score above 0, hold API responses so skeletons can be compared box for box with the loaded page, track element positions every animation frame through thread open and message expand, and check render budgets. The budgets are 1.5 times the baselines measured against `vite dev`, which runs about three times slower than a production build.

The comparison suite renders every email in the seeded corpus (`apps/server/src/dev/seed/cases/rendering-*.ts`). It checks the visible lines, read from layout and not `innerText`, against `apps/web/e2e/golden/<email>.txt`. Light and dark screenshots for a few key emails live in `apps/web/e2e/visual`. They are recorded on macOS, so the visual spec skips on other platforms unless `E2E_VISUAL=1`. After an intended change, run with `-- --update-snapshots` and review the golden diff before committing it.

## Apps

- `apps/server` — Effect HTTP server with health and authentication routes
- `apps/web` — TanStack Start dashboard shell and landing page

The cstack skills live in `.agents/skills` and `.claude/skills`.
