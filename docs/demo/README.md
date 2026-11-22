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

The fakes' control servers (3043, 3045) are where live triggers such as a new email or Slack message are injected.

## Desktop app

`bun run demo:desktop` opens the Electron app as **Avazal Demo**, signed in as `charlie@avazal.test` against the running demo, with no browser step. Run `bun run demo:up` first; without it the command says so and stops.

| Command | What it does |
| - | - |
| `bun run demo:desktop` | Quits any running Avazal Demo, deletes its data, builds the app when the source changed (a few minutes the first time, instant after) and opens it signed in. |
| `bun run demo:desktop quit` | Quits Avazal Demo. Run it before `demo:down`. |

Before the next take: `bun run demo:reset`, then `bun run demo:desktop`. The relaunch starts from an empty data dir, so nothing cached before the reset shows. A window left open through a reset keeps showing its cached pre-reset data until it is relaunched.

It never touches the installed Avazal or Avazal Dev:

- Its own name and data dir: `.e2e/demo/desktop/user-data` (`demo:down` deletes it). On macOS it runs from `apps/desktop/.demo-app/Avazal Demo.app`, a renamed Electron with bundle id `com.avazal.desktop.demo`, so it has its own Dock icon and single-instance lock.
- Its own link scheme, `com.avazal.desktop.demo`, so it never claims the `com.avazal.desktop.dev` links that open Avazal Dev.
- A mock keychain, so it adds no Keychain items.
- It signs in by calling the demo server's `/api/dev/sign-in` itself (`AVAZAL_TEST_ORG_SIGN_IN=1`, honoured only when running from source; the route only exists with `DEV_SANDBOX` on and only answers loopback). Clicking **Sign in** after a reset signs in as the test org the same way.

Logs are in `.e2e/demo/desktop/app.log` and `build.log`. Extra arguments are passed to Electron, for example `bun run demo:desktop --remote-debugging-port=9333` to drive or record it over CDP. `apps/desktop/e2e/specs/32-demo-sign-in.spec.ts` covers the sign-in.
