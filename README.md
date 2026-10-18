# Avazal core

A clean Avazal platform scaffold. It contains the shared database, authentication, organizations, email, typed API boundary, dashboard shell, and landing page.

## Setup

```sh
bun install
bun run db:migrate
bun dev
```

`bun dev` starts the API on `http://127.0.0.1:3003` and the web app on `http://localhost:3005`.

The checked-in `.env.example` is for Docker Postgres on port 5433. A local `.env.local` can point at another Postgres instance; it is ignored by Git.

## Packages

- `@avazal/schema` — shared wire contracts
- `@avazal/db` — Drizzle schema, migrations, and Postgres client
- `@avazal/auth` — Better Auth with organizations and OAuth
- `@avazal/email` — Resend-backed email with a local no-provider fallback
- `@avazal/ui` — shared React components
- `@avazal/gmail-fake` — in-memory Gmail API server for tests
- `@avazal/testing` — integration harness: `TestDatabase`, `TestQueue`, `PubSubSigner`, and `it.layer`

## Tests

`bun run test` runs unit tests. `bun run test:integration` starts Postgres and LocalStack from `docker-compose.yml`, runs every `*.integration.test.ts` file, and fails if any test database or queue is left behind.

## Apps

- `apps/server` — Effect HTTP server with health and authentication routes
- `apps/web` — TanStack Start dashboard shell and landing page

The cstack skills live in `.agents/skills` and `.claude/skills`.
