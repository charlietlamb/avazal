# Avazal

Avazal records what happens across a team's Slack, GitHub and Linear in one Ledger, and answers questions about it in a dashboard, an API, an MCP server and a Slackbot. The same repository holds Avazal Workspace, the mail and chat client for web and desktop. One web app serves both: the Ledger dashboard at `/` and the Workspace at `/w`. The [Ledger plan](docs/ledger/plan.md) is the source of truth for where this is going.

## Prerequisites

- [Bun](https://bun.sh) 1.3.14 (the `packageManager` in `package.json`)
- Docker, for Postgres 18 on port 5433 and LocalStack (SQS, S3, KMS) on port 4566 (`docker-compose.yml`)
- The [Infisical CLI](https://infisical.com/docs/cli/overview), signed in with `infisical login` and with access to the `avazal` project. Every secret lives there; see the [secrets skill](.agents/skills/secrets/SKILL.md). Without access you can still run everything against the test org (see [Without Infisical](#without-infisical)).
- Node 22 or later, only for `bun run start` and the desktop app

## Getting started

```sh
bun install
cp .env.example .env
bun run db:setup
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5433/avazal bun --cwd packages/ledger db:migrate
bun run db:seed
```

`db:setup` starts Postgres and LocalStack and applies the Workspace migrations (`packages/db/drizzle`). The Ledger keeps its own migrations (`packages/ledger/drizzle-ledger`) in the `ledger` schema of the same database, and only the line after it applies those. `db:seed` creates `charlie@avazal.test` in the `Avazal Test` org; see [Test org](#test-org).

Then add the Ledger settings to `.env.local`, which Git ignores and which overrides `.env`. Infisical `dev` has none of them, and without them the Ledger API answers 503:

```sh
LEDGER_DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5433/avazal
LEDGER_CURSOR_KEY=local-ledger-cursor-key
LEDGER_API_URL=http://127.0.0.1:3003
LEDGER_SITE_ORIGIN=http://127.0.0.1:3005
LEDGER_BETTER_AUTH_URL=http://localhost:3005
LEDGER_AUTH_TRUSTED_ORIGINS=http://localhost:3005,http://127.0.0.1:3005
DEV_SANDBOX=true
```

`LEDGER_SITE_ORIGIN` must be `https://www.avazal.com` or a loopback origin, and `localhost` does not count, so use `127.0.0.1`. Without `LEDGER_API_URL` the web app proxies `/api/ledger/*` to production.

Start the API and web app:

```sh
bun dev
```

| What | Where |
| - | - |
| Web app (Ledger at `/`, Workspace at `/w`) | http://localhost:3005 |
| API (Workspace and Ledger in one process) | http://127.0.0.1:3003 |
| Health, including the database, KMS and Ledger | http://127.0.0.1:3003/healthz/deep |

`bun dev` runs `turbo dev` under `infisical run --env=dev --recursive`, so Infisical `dev` values override `.env`. Its `DATABASE_URL` and AWS endpoints point at the local Docker services.

### Without Infisical

`bunx turbo dev` starts the same API and web app from `.env` and `.env.local` alone. The test org, mail, the Ledger dashboard and the API work. Google, Slack, GitHub and Linear connections, AI drafting and Resend email need real credentials from Infisical `dev`.

### Test org

With `DEV_SANDBOX=true`, the landing page shows **Use test org** under sign in, which signs you in as `charlie@avazal.test` (seeding first if needed). Sandbox mailboxes never call Google, and replies are recorded locally as sent mail. `DEV_SANDBOX` is off by default and ignored when `NODE_ENV=production`.

`bun run db:seed` resets that org's mail to the canonical seed and touches nothing else. `bun run db:seed <scenario>` loads a QA mailbox instead: `empty`, `three`, `categories`, `edge` (long, RTL, no subject, many participants, attachments, drafts), `bulk` (2,000 threads) or `mixed`. Seed cases live in `apps/server/src/dev/seed/cases.ts`.

### Desktop

`bun run dev:desktop` starts the API, the desktop renderer on http://localhost:3007 and the Avazal Dev Electron app. It also starts the web app on port 3005, because Google OAuth callbacks and `BETTER_AUTH_URL` point there and the browser hand-off pages (`/desktop/sign-in`, `/desktop/return`) are served from it. When `AUTH_TRUSTED_ORIGINS` is unset, both local origins are trusted. Each entry is an exact origin as a browser sends it, such as `http://localhost:3005`: lower case, no trailing slash, no path and no wildcard. Installed local builds are covered in [local desktop](docs/development/local-desktop.md).

### Database

| Command | What it does |
| - | - |
| `bun run db:up` / `db:down` | Start or stop Postgres and LocalStack |
| `bun run db:reset` | Delete the volumes, then `db:setup` again |
| `bun run db:generate` | Generate a Workspace migration from `packages/db/src/schema.ts` |
| `bun --cwd packages/ledger db:generate` | Generate a Ledger migration |
| `bun run db:studio` | Drizzle Studio on the Workspace schema |

## Checks and tests

Checks run locally and in agent sessions, never on GitHub Actions. The pre-commit hook runs `bun run fix`, `check`, `typecheck`, `knip` and `test`.

| Command | What |
| - | - |
| `bun run check` | Ultracite lint, the comment ratchet and the judgements ratchet. `bun run fix` fixes and updates both ratchets. Code comments are banned; decisions go in [docs/adr](docs/adr/README.md). |
| `bun run typecheck` | Every package and the scripts |
| `bun run knip` | Unused files, exports and dependencies |
| `bun run test` | Unit tests |
| `bun run test:integration [apps/server\|packages/<name>]` | Integration tests on isolated databases and queues, with a leak check. Reuses Postgres on 5433 and LocalStack on 4566 when they answer, otherwise starts a private Postgres (needs `initdb` on the `PATH`) and moto (through `uvx`, or `python3` with moto installed). No secrets. `packages/ledger` alone takes about 9 minutes. |
| `bun run test:e2e [spec]` | Playwright web specs against a throwaway stack. No Docker or secrets. |
| `bun run test:e2e:desktop [spec]` | Electron specs, under xvfb on Linux |

The [cloud E2E runbook](docs/development/cloud-e2e.md) covers tooling, the tiers that need secrets (`test:contract`, `test:real-slack`), the hermetic stack and its ports, and quarantined specs. The [cloud-e2e skill](.claude/skills/cloud-e2e/SKILL.md) is the short version, including the Ledger agent's live run.

The layout specs (`10-layout-shift` to `13-perf-budgets`) fail on any layout shift and on render budgets 1.5 times the `vite dev` baselines. The comparison suite renders every seeded email (`apps/server/src/dev/seed/cases/rendering-*.ts`) and checks the visible lines against `apps/web/e2e/golden/<email>.txt`. Light and dark screenshots in `apps/web/e2e/visual` are recorded on macOS, so that spec skips elsewhere unless `E2E_VISUAL=1`. After an intended change, run with `-- --update-snapshots` and review the diff before committing.

## Deploying

The Workspace and Ledger APIs ship together as one AWS App Runner service on `api.avazal.com`; the web app runs on Vercel at `www.avazal.com`. Deploy the API before the web app that depends on it. Deploys are manual, from a clean checkout of `main`, with Infisical `prod` credentials: follow the [deploy skill](.agents/skills/deploy/SKILL.md) and the [server deploy runbook](docs/runbooks/deploy-server.md), which covers migration ordering. A server deploy is done when https://api.avazal.com/healthz/deep reports `ok` with `revision` and `ledger.revision` equal to the commit. Desktop releases use the [update skill](.agents/skills/update/SKILL.md). The GitHub workflows in `.github/workflows` are a fallback only Charlie starts.

## Repository layout

| Path | What |
| - | - |
| `apps/server` | The API process: the Workspace API, workers, and the Ledger API mounted from `apps/ledger-api` |
| `apps/ledger-api` | Ledger HTTP API, MCP, provider intake and the Slackbot agent (`agent/`, see [agent harness](docs/ledger/agent-harness.md)) |
| `apps/web` | TanStack Start web app: landing, Ledger dashboard, Workspace under `/w` |
| `apps/desktop` | Electron app around the web renderer |
| `apps/docs` | Public API and MCP docs at https://docs.avazal.com. `bun run docs:generate` regenerates the OpenAPI reference, `bun run --cwd apps/docs test` checks it matches the code, `bun run --cwd apps/docs preview` previews the site. |
| `apps/cli`, `apps/ledger-cli` | Workspace and Ledger command-line clients |
| `packages/ledger` | Ledger domain: intake, linking, Inbox, asks, triggers, and its Drizzle schema |
| `packages/db` | Workspace Drizzle schema, migrations and Postgres client |
| `packages/schema` | Shared wire contracts |
| `packages/ui` | Shared React components |
| `packages/fakes`, `packages/testing` | In-memory Gmail and Slack servers, and the integration harness |
| `packages/*` | Other domain packages: mail, chat, calendar, contacts, agents, AI, billing and more |
| `infra` | Deploy, migration and AWS scripts |
| `docker-compose.yml`, `docker/` | Local Postgres and LocalStack |
| `scripts` | Repository checks, e2e stack and cloud session scripts |

## Docs

- [docs/ledger](docs/ledger): the plan, [principles](docs/ledger/principles.md), [API](docs/ledger/api.md), [Inbox](docs/ledger/inbox-overview.md) and [triggers](docs/ledger/triggers-v1.md)
- [docs/adr](docs/adr/README.md): decision records
- [docs/design](docs/design): UI specs; Paper boards are the source of truth (see [AGENTS.md](AGENTS.md))
- [docs/runbooks](docs/runbooks): production operations
- [AGENTS.md](AGENTS.md) and the skills in `.agents/skills` and `.claude/skills`: rules for agents working here
