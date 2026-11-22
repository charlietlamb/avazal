# Demo environment

A persistent, offline Avazal stack for client demos and recordings. One command each brings it up, puts it back to the canonical state, and tears it down.

**Start with the [Demo app](#demo-app):** run `bun run demo:install` once, then start, reset and stop the demo from **Avazal Demo**. The commands below are the terminal fallback.

| Command | What it does | Typical time |
| - | - | - |
| `bun run demo:up` | Starts Postgres and AWS (shared or private), migrates and seeds `avazal_demo`, snapshots it, starts the Gmail and Slack fakes, server and web. Running it again while up just prints the URLs. | ~12–15 s |
| `bun run demo:reset` | Restores the post-seed snapshot, purges and recreates the queues (the attachments bucket is kept, so file bodies in the snapshot still open) and restarts the fakes and server. Web keeps running. | ~4–5 s |
| `bun run demo:reset --reseed` | Same, but first recreates the queues and bucket, runs the seed again and retakes the snapshot. Use it after changing seed data or when relative dates have drifted. | ~15 s |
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

Fire live events into the open app during a demo: a new email that is classified and drafted, a Slack message, thread reply, DM, reaction, typing indicator or edit. Each goes through the real sync or ingest path, so it appears with no reload. Design and limits: [triggers-design.md](triggers-design.md).

| Command | What it does |
| - | - |
| `bun run demo:trigger --list` | Lists presets and scenarios. |
| `bun run demo:trigger <preset>` | Fires one preset, e.g. `email-investor`, `slack-customers`, `slack-react-eyes`. |
| `bun run demo:trigger next` | Fires the next step of the active scenario, or the next default email. |
| `bun run demo:trigger story <name>` | Picks a scenario and plays it, e.g. `investor-follow-up`. |
| `bun run demo:trigger scenario <name>` / `play` / `stop` / `state` | Steps a scenario by hand. |

Presets and scenarios live in one file, `apps/server/src/dev/demo-presets.ts`. The API is `/api/dev/demo/*` on the demo server, only with `DEV_SANDBOX` on and only from this machine.

## Demo app

**Avazal Demo** is the control surface for the demo. Install it once; after that, demos run from the app and never need a terminal.

### Install once

```sh
bun run demo:install
```

It builds the desktop app from this checkout and puts **Avazal Demo.app** in `~/Applications`, with a green Avazal icon and the repository path baked in, so it shows up in Spotlight and can stay in the Dock. Running it again (after a `git pull`, say) rebuilds only what changed and replaces the app in place. If Avazal Demo is open, it is quit first.

### Use the app

- **Open Avazal Demo.** If the demo stack isn't running, the app starts it (`scripts/demo/demo.sh up`) and shows each step: database, demo data, server, web app, sign-in. It then signs in as `charlie@avazal.test` and opens the inbox. If the stack is already up, it just signs in.
- **Demo ▸ Reset Demo (⌘⇧R)** runs `demo.sh reset`, clears the app's cookies, storage and cache in place, signs back in and reloads. No relaunch; about 5 seconds.
- **Demo ▸ Reset with Fresh Dates** runs `demo.sh reset --reseed`, for when relative dates have drifted.
- **Demo ▸ Next Message (⌘⇧N)** fires the next step of the selected scenario, or the next default email. **Demo ▸ Scenario** picks a scenario; **Play Scenario** and **Stop Scenario** run it on a timer. These use the [trigger API](#triggers) and are greyed out while it isn't reachable.
- **Demo ▸ Show Demo Controls (⌘⇧D)** opens a small always-on-top window with the stack status (Starting, Running, Error) and Reset buttons. Drag it to a second screen: it is a separate window and is excluded from screen capture, so it never shows up in a recording of the main window. Below the buttons it shows the web trigger panel (`/dev/demo`) once that page exists; until then it says live triggers are coming and points to the Demo menu.
- **Demo ▸ Open in Browser** opens the demo web app (`http://127.0.0.1:3040`) in your browser.
- **Demo ▸ Stop Demo and Quit** runs `demo.sh down` and quits. Nothing is left running.
- **Quit (⌘Q)** leaves the stack running, so the next launch opens straight away.

If something is missing, the loading screen says what and how to fix it, with **Try again**: Docker Desktop not running, or no Docker and no Postgres. When Docker is running but its services are down, the app runs `bun run db:up` itself.

### First run on a Mac

A checklist for a fresh Mac. Each step says what success looks like.

1. **Prerequisites.** Install [Docker Desktop](https://www.docker.com/products/docker-desktop/) and open it; wait until it shows **Engine running**. Install [Bun](https://bun.sh). Success: `docker info` prints server details without an error, and `bun --version` prints a version.
2. **`git pull`** in the repository. Success: it fast-forwards or says `Already up to date.`
3. **`bun install`**. Success: it ends with a line like `N packages installed` and no `error:` lines.
4. **`bun run db:up`**. Success: `docker compose` reports the `postgres` and `localstack` containers as `Healthy` (or `Running`), and `docker ps` lists both.
5. **`bun run demo:install`**. The first run builds the app, which takes a few minutes; later runs are quick. Success: it prints `Installed /Users/<you>/Applications/Avazal Demo.app.`, and `~/Applications` contains **Avazal Demo** with a green icon.
6. **Open Avazal Demo** from Spotlight (⌘Space, type "Avazal Demo") or from `~/Applications`. Success: a small dark window headed **Avazal Demo**, *Getting the demo ready*, ticks off *Starting the database*, *Loading demo data*, *Starting the server*, *Starting the web app* and *Signing in* in about 15–30 seconds. It then closes, and the main window opens on the inbox as `charlie@avazal.test`. The menu bar has a **Demo** menu, and the Dock shows the green icon.
7. **Check reset.** Send a chat message or archive an email, then choose **Demo ▸ Reset Demo** (⌘⇧R). Success: a *Resetting the demo* window shows for about 5 seconds, the main window reloads, still signed in, and the change is gone.
8. **Check the controls.** Press ⌘⇧D. Success: a small *Demo controls* window opens on top, with a green **Running** dot and **Reset demo**. Press ⌘⇧N in the main window; a new email arrives in the inbox within a few seconds.
9. **Check stop.** Choose **Demo ▸ Stop Demo and Quit**. Success: the app quits, and `bun run demo:status` shows every process `stopped`.

If a step fails, check these logs (paths are relative to the repository):

| Log | What it covers |
| - | - |
| `.e2e/demo-desktop/app.log` | The app itself, including the error behind any loading-screen failure. Rewritten at each launch. |
| `.e2e/demo-desktop/build.log` | The desktop build that `demo:install` runs. |
| `.e2e/demo/*.log` | The stack: `server.log`, `web.log`, `gmail.log`, `slack.log`, `seed.log`, `migrate.log`. `demo:down` deletes them. |
| `docker compose logs postgres localstack` | Docker services from `db:up`. |

The loading screen's error view also shows the last lines of the failing command.

### How it stays separate

It never touches the installed Avazal or Avazal Dev:

- **Its own name, bundle id and data.** The bundle id is `com.avazal.desktop.demo`, so it has its own Dock icon and single-instance lock. Its data lives in `.e2e/demo-desktop/user-data`. The installed app is a renamed Electron whose launcher runs this checkout's build (`apps/desktop/out`), so source changes reach it after the next `demo:install`.
- **Its own link scheme,** `com.avazal.desktop.demo`, so it never claims the `com.avazal.desktop.dev` links that open Avazal Dev.
- **A mock keychain,** so it adds no Keychain items.
- **Test-org sign-in.** It signs in by calling the demo server's `/api/dev/sign-in` itself. Demo mode turns on only when the app runs from source with `AVAZAL_DEMO_ROOT` set, the route only exists with `DEV_SANDBOX` on, and it only answers loopback. Clicking **Sign in** after a sign-out signs in as the test org the same way.

### Terminal fallback

| Command | What it does |
| - | - |
| `bun run demo:desktop` | Builds the app when the source changed and opens Avazal Demo, which starts the stack itself. Works on Linux too. |
| `bun run demo:desktop quit` | Quits Avazal Demo and leaves the stack running. |

Extra arguments are passed to Electron. For example, `bun run demo:desktop --remote-debugging-port=9333` lets you drive or record the app over CDP. `apps/desktop/e2e/specs/32-demo-sign-in.spec.ts` covers sign-in, the Demo menu and its live triggers, the controls window, the in-place reset and Stop Demo and Quit.
