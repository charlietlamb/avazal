# Avazal core

Avazal’s server, web and desktop apps, shared packages, and public developer docs.

## Setup

Use the Bun version pinned in [`package.json`](package.json). For `bun dev` and `bun run dev:desktop`, install the Infisical CLI and sign in with `infisical login` using an account with access to this project's `dev` environment. If you only need a seeded app without provider credentials or Docker, use [hermetic QA or managed Preview](docs/development/cloud-e2e.md).

For local development, copy [`.env.example`](.env.example) to `.env` if you do not already have one. The default setup needs Docker Compose and targets Postgres on port 5433. If you bring your own development database, use Postgres 15 or later and set `DATABASE_URL` in the git-ignored `.env.local`. The [migration config](packages/db/drizzle.config.ts) checks the shell's `DATABASE_URL` first, then `.env.local`, then `.env`; confirm it targets development before migrating or reseeding.

```sh
bun install
bun run db:setup
bun dev
```

`db:setup` starts [Docker Postgres and LocalStack](docker-compose.yml) and runs migrations. If your development Postgres and required AWS-compatible services are already running, use `bun run db:migrate` instead. Use the main checkout for Compose, not a worktree.

`bun dev` starts the API on `http://127.0.0.1:3003` and the web app on `http://localhost:3005`.

`bun run dev:desktop` starts the API, the desktop renderer on `http://localhost:3007` and the Avazal Dev app. It also starts the web app on `http://localhost:3005`, because Google OAuth callbacks and `BETTER_AUTH_URL` point there and the browser hand-off pages (`/desktop/sign-in`, `/desktop/return`) are served from it. When `AUTH_TRUSTED_ORIGINS` is unset, the [auth defaults](packages/auth/src/config.ts) trust both localhost origins. An explicit list replaces the defaults: if you copied `.env.example`, add `http://localhost:3007` to its port-3005 list for desktop development.

### Test org

To use the local dev app without connecting a Google mailbox, set `DEV_SANDBOX=true` in `.env.local`, then seed the test org:

```sh
bun run db:setup
bun run db:seed
bun dev
```

`db:seed` creates `charlie@avazal.test` in the `Avazal Test` org with a sandbox mailbox full of sample mail. Reseeding replaces the sandbox mail, enables AI drafts, and clears the test user's draft instructions. The [reseed guard](apps/server/src/dev/seed/sandbox-connections.ts) refuses to reset an org with any non-sandbox mail or chat connection, including OAuth-connected fakes. With `DEV_SANDBOX=true`, the landing page shows **Use test org** under sign in, which signs you in as the test user (seeding first if needed). Sandbox mailboxes never call Google: replies are recorded locally as sent mail. `DEV_SANDBOX` is off by default and ignored when `NODE_ENV=production`. Add seed cases in [`cases.ts`](apps/server/src/dev/seed/cases.ts). `bun run db:seed <scenario>` reseeds the test org with a QA mailbox instead: `empty`, `three`, `categories`, `edge` (long, RTL, no subject, many participants, attachments, drafts), `bulk` (2,000 threads) or `mixed`.

## Developer docs

The API and MCP docs live in `apps/docs` and are served at https://docs.avazal.com. `bun run docs:generate` rebuilds the parts that come from code (the API reference, tool catalogue, scope, risk and id tables, and MCP config snippets), and `bun run test` fails when they are stale. Preview them with `bun run --cwd apps/docs preview`. A running server also serves its own live reference at `/v1/docs`.

## Tests

`bun run test` runs the unit and repository tests. For the full local check sequence, see the [pre-commit hook](.husky/pre-commit). The [hermetic stack runbook](docs/development/cloud-e2e.md#hermetic-stack) covers spec selection, throwaway stacks, and integration tests without Docker or provider secrets. See [mail rendering baselines](docs/development/cloud-e2e.md#mail-rendering-baselines) and [layout and performance](docs/development/cloud-e2e.md#layout-and-performance) for those checks, and use the [tier table](docs/development/cloud-e2e.md#tiers) for separate contract, live-provider, or isolated macOS checks.

## Repository map

- Apps: [Effect API](apps/server), [TanStack Start web app](apps/web), [Electron desktop app](apps/desktop), [CLI](apps/cli), and [developer docs](apps/docs).
- Shared code: [wire contracts](packages/schema), [Drizzle schema and migrations](packages/db), [Better Auth and OAuth](packages/auth), [Resend email with a local fallback](packages/email), and [React UI](packages/ui).
- Test infrastructure: [in-memory provider fakes](packages/fakes) and the [integration harness](packages/testing) (`TestDatabase`, `TestQueue`, `PubSubSigner`, and `it.layer`).

Agent entry points are [AGENTS.md](AGENTS.md) and [CLAUDE.md](CLAUDE.md); project skills live in [`.agents/skills`](.agents/skills) and [`.claude/skills`](.claude/skills). Release operations are in the [server deploy runbook](docs/runbooks/deploy-server.md).
