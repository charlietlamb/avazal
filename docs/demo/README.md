# Demo environment

A persistent, offline Avazal stack for client demos and recordings. One command each brings it up, puts it back to the canonical state, and tears it down.

| Command | What it does | Typical time |
| - | - | - |
| `bun run demo:up` | Starts Postgres and AWS (shared or private), migrates and seeds `avazal_demo`, snapshots it, starts the Gmail and Slack fakes, server and web. Running it again while up just prints the URLs. | ~12–15 s |
| `bun run demo:reset` | Restores the post-seed snapshot, recreates the queues and restarts the fakes and server. Web keeps running. | ~4–5 s |
| `bun run demo:reset --reseed` | Same, but runs the seed again first and retakes the snapshot. Use it after changing seed data or when relative dates have drifted. | ~15 s |
| `bun run demo:down` | Stops every process, deletes the queues and bucket, drops both databases and private services, removes `.e2e/demo`. | ~3 s |
| `bun run demo:status` | Lists processes, databases and the web URL. | |
| `bun run demo:checksum` | Prints row count and content hash per table (excluding `session` and `verification`). Two checksums taken after resets are identical. | |

## Using it

1. `bun run demo:up`
2. Open `http://127.0.0.1:3040` and click **Use test org**. You are `charlie@avazal.test` in the Avazal Test org, with the canonical mailbox and the sandbox Slack workspace.
3. Demo. Before the next take, `bun run demo:reset` and click **Use test org** again.

Reset signs the browser out on purpose: the web app caches mail and resume points on the device, and a session that survived the reset would show the pre-reset data. Signing back in starts from a clean cache.

## How it works

`scripts/demo/demo.sh` reuses the e2e harness: `scripts/e2e/services.sh` picks shared Postgres 5433 and LocalStack 4566 when they answer (`bun run db:up` on a Mac) and otherwise starts private ones under `/tmp`, so it also runs headless in a cloud sandbox with no Docker. `scripts/e2e/stack-env.sh` holds the environment and process launchers shared with `apps/web/e2e/stack.sh`: `DEV_SANDBOX=true`, every provider URL pointed at a fake, and the offline guard on (`E2E_OFFLINE=0` turns it off).

State lives in `.e2e/demo`: pid files, `services.env`, `aws.env` and every process log (`server.log`, `web.log`, `gmail.log`, `slack.log`, `seed.log`, `migrate.log`).

After seeding, `demo:up` copies `avazal_demo` to `avazal_demo_snapshot` with `CREATE DATABASE ... TEMPLATE`. Reset drops `avazal_demo` and recreates it from the snapshot, which is a file copy, and restarts the processes that hold in-memory state (server, Gmail fake, Slack fake).

## Seed data

`scripts/demo/seed.sh` is the single seed entry point: today the canonical mail seed plus `seed-chat canonical`. `DEMO_SCENARIO=<name>` passes a scenario to the mail seed (`bun run demo:up` or `demo:reset --reseed`). A richer demo dataset replaces the body of `seed.sh`; nothing else changes.

## Ports and overrides

| Variable | Default |
| - | - |
| `DEMO_WEB_PORT` | 3040 |
| `DEMO_SERVER_PORT` | 3041 |
| `DEMO_GMAIL_PORT`, `DEMO_GMAIL_CONTROL_PORT` | 3042, 3043 |
| `DEMO_SLACK_PORT`, `DEMO_SLACK_CONTROL_PORT` | 3044, 3045 |
| `DEMO_DATABASE` | `avazal_demo` |
| `DEMO_STATE_DIR` | `.e2e/demo` |

## Triggers

Fire live events into the running demo. Each one goes through the real sync or ingest path and appears in an open window with no reload. `demo:reset` undoes them.

```sh
bun run demo:trigger --list                         # every event, its flags, presets and stories
bun run demo:trigger email --preset term-sheet      # investor email, files under Needs reply with a draft
bun run demo:trigger message --channel '#eng' --from 'Daniel Ortiz' --text 'Deploy is green'
bun run demo:trigger story investor-ping            # email, Slack ping, typing, thread reply over 14 s
```

| Event | Presets |
| - | - |
| `email` | `term-sheet`, `rollout-slip`, `board-digest` (newsletter, lands in Updates) |
| `message` | `term-sheet-heads-up`, `acme-signed`, `deploy-green` |
| `reply` | `pull-metrics`, `onboarding-pack`, `rollout-plan` |
| `dm` | `maya-review`, `sarah-renewal`, `daniel-blocked` |
| `reaction` | `tada-customers`, `rocket-eng`, `eyes-leadership` |
| `typing` | `sarah-leadership`, `maya-dm`, `tom-customers` |
| `edit` | `acme-time`, `deploy-time` |
| `file` | `onboarding-mocks`, `pilot-dashboard` |

Stories: `investor-ping`, `customer-win`, `busy-morning`.

In the web app, **Ctrl+Alt+D** opens a small floating panel with the same presets and stories; click one to fire it and press the shortcut or Esc to hide it. `/dev/demo` shows the same list on its own page. The panel exists only in dev builds and the endpoint only answers on this machine with `DEV_SANDBOX=true`.

Presets live in `apps/server/src/dev/demo/presets.ts`. A new dataset edits only that file. How each event is injected, and why calendar, agent, Linear and GitHub events are not included yet, is in [triggers-design.md](triggers-design.md).

## Desktop app

The desktop app reads its API and web URLs from `AVAZAL_API_URL` and `AVAZAL_WEB_URL`. To point a source build at the demo, run the renderer and Electron without Infisical:

```sh
bun --cwd apps/web dev:desktop
AVAZAL_API_URL=http://127.0.0.1:3041 AVAZAL_WEB_URL=http://127.0.0.1:3040 bun --cwd apps/desktop dev:desktop
```

This path has not been verified end to end; desktop sign-in may also need the desktop origin added to `AUTH_TRUSTED_ORIGINS` in `scripts/e2e/stack-env.sh`.
