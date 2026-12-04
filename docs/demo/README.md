# Demo environment

A persistent, offline Avazal stack for client demos and recordings. One command each brings it up, puts it back to the canonical state, and tears it down.

**Start with the [Demo app](#demo-app):** run `bun run demo:install` once, then start, reset and stop the demo from **Avazal Demo**. The commands below are the terminal fallback.

| Command | What it does | Typical time |
| - | - | - |
| `bun run demo:up` | Starts Postgres and AWS (shared or private), migrates and seeds `avazal_demo`, snapshots it, starts the Gmail, Slack and GitHub fakes, server and web. Running it again while up just prints the URLs. | ~12–15 s |
| `bun run demo:reset` | Restores the post-seed snapshot, purges and recreates the queues (the attachments bucket is kept, so file bodies in the snapshot still open) and restarts the fakes and server. Web keeps running. | ~4–5 s |
| `bun run demo:reset --reseed` | Same, but first recreates the queues and bucket, runs the seed again and retakes the snapshot. Use it after changing seed data or when relative dates have drifted. | ~15 s |
| `bun run demo:down` | Stops every process, deletes the queues and bucket, drops both databases and private services, removes `.e2e/demo`. | ~3 s |
| `bun run demo:status` | Lists processes, databases and the web URL. | |
| `bun run demo:checksum` | Prints row count and content hash per table (excluding `session` and `verification`). Two checksums taken after resets are identical. | |

## Using it

1. Start a stopped stack with `E2E_WEB_MODE=dev bun run demo:up`. The browser's **Use test org** button is absent in production builds. If the stack is already running in production mode, stop it with `bun run demo:down` first; reset leaves the web process running. Stopping deletes the disposable demo state.
2. Open `http://127.0.0.1:3040` and click **Use test org**. You are `charlie@avazal.test` in the Avazal Test org, with the Brindle seed by default.
3. Demo. Before the next take, `bun run demo:reset` and click **Use test org** again.

Reset signs the browser out on purpose: the web app caches mail and resume points on the device, and a session that survived the reset would show the pre-reset data. Signing back in starts from a clean cache.

## How it works

`scripts/demo/demo.sh` reuses the e2e harness: `scripts/e2e/services.sh` picks shared Postgres 5433 and LocalStack 4566 when they answer (`bun run db:up` on a Mac) and otherwise starts private ones under `/tmp`, so it also runs headless in a cloud sandbox with no Docker. `scripts/e2e/stack-env.sh` holds the environment and process launchers shared with `apps/web/e2e/stack.sh`: `DEV_SANDBOX=true`, every provider URL pointed at a fake, and the offline guard on (`E2E_OFFLINE=0` turns it off).

State lives in `.e2e/demo`: pid files, `services.env`, `aws.env` and every process log (`server.log`, `web.log`, `gmail.log`, `slack.log`, `github.log`, `seed.log`, `migrate.log`).

After seeding, `demo:up` copies `avazal_demo` to `avazal_demo_snapshot` with `CREATE DATABASE ... TEMPLATE`. Reset drops `avazal_demo` and recreates it from the snapshot, which is a file copy, and restarts the processes that hold in-memory state (server and all three fakes).

## Seed data

See [Choosing a demo fixture](feature-map.md) if you need provider OAuth or sync rather than the Brindle story.

[`scripts/demo/seed.sh`](../../scripts/demo/seed.sh) is the single seed entry point. It runs the `demo` mail and chat scenarios, then the demo surface seeder. `DEMO_SCENARIO=<name>` swaps the mail scenario (`canonical`, `edge`, `mixed`, …), seeds canonical chat, and skips the demo surfaces; QA and e2e seeds are unchanged.

## Demo story

You are Charlie, CEO of **Brindle** (`brindle.test`), a startup selling billing infrastructure to AI companies. The team is Maya Chen (design lead), Daniel Ortiz (engineer), Priya Raman (product designer), Sarah Kim (customer success) and Tom Becker (engineering manager). The code lives in `brindle/billing-api`: #482 proration fix, #491 invoice layout v3, #494 credit balance, #497 SCIM provisioning, #503 EU data residency, #505 bulk export and #508 audit log API.

Customers, investors, partners, vendors and candidates are 52 invented people at real companies on their real domains: NVIDIA (Ana Ruiz, Olive Grant, Raj Malhotra, Keiko Tanaka), Shopify (Nina Alvarez, Marcus Bell, Ingrid Solberg, Ethan Ross), Figma (Ben Carter, Chloe Martin), Apple (Helena Brooks, Victor Almeida, Nathan Cole), a16z (Julia Brandt, Rohan Iyer), Sequoia (James Wu, Amara Obi), Stripe (Lena Fischer, Dev Kapoor) and one or two people each at Microsoft, Google, Amazon, Meta, OpenAI, Anthropic, Notion, Linear, Vercel, Datadog, Snowflake, Airbnb, Uber, Spotify, Netflix, Salesforce, Adobe, Atlassian, Ramp, Brex, Cursor, Perplexity, Hugging Face, Cloudflare and GitHub. Candidates write from `gmail.com`. No name belongs to a real employee. Only Brindle and its team use `.test`.

People (with title, relationship and Slack ID), companies and logos, the repository and PRs, channels and the customer request catalog come from one place, `packages/fixtures/src/story.ts`, shared by the chat board fixture, the demo seed and the trigger presets.

Avatars work offline: 61 WebP portraits in `apps/web/public/demo/avatars` and logo tiles in `apps/web/public/demo/logos`, served by the web app. Sources and licences are in `apps/web/public/demo/README.md`. Contacts carry them as their photo, Slack members as their profile image.

The same people, customers and PRs run through every surface:

| Surface | What it shows |
| - | - |
| Inbox | 172 threads across every tab, 91 of them conversations, from customers, investors, partners, candidates, vendors, the team and notification senders (GitHub, Stripe, Vercel, Linear, Ramp, Datadog). 32 carry a ready AI draft, so drafting shows with no AI key. |
| Calendar | Two calendars and three weeks around today: standups, 1:1s, focus blocks, customer calls with NVIDIA, Shopify, Figma and Apple, Rosa's interview and debrief, board prep and the board meeting. Today is always a working day, even when the demo runs at a weekend. |
| Contacts | All 52 external people and the team with photo, company, title and mail and meeting history; Ana, James and Ben are pinned. |
| Chat | 22 conversations and about 900 messages over the last few weeks: team channels, shared external channels `#nvidia`, `#shopify`, `#figma`, `#stripe` and `#vercel` under External connections, and DMs, with threads, reactions, pins and edits. |
| Customer requests | A todo list of 15 requests (NVIDIA: SSO + SCIM, Apple: Data residency, Shopify: Bulk export and more), each linked to the email or Slack message it came from and to its PRD and PR, with owners, due dates and statuses. |
| Agents | Six runs with full transcripts: credit balance (running), Shopify streaming export (needs you), proration fix and invoice v3 (idle, with PRs), stripe-node v18 upgrade (failed on type errors) and the ledger test fix (done; the sidebar lists only open and failed runs, so it shows by link). A scripted agent connection (`fake_e2e_key_1234`), Scout and Ledger identities, a Datadog and a CLI key. |
| Work items | GitHub installation for `brindle/billing-api` with every story PR and linked issues, attached to the agent runs and the customer requests. |
| Files | 24 documents in five folders: six PRDs (SSO + SCIM, data residency, bulk export, audit log, spend alerts, hybrid pricing), pricing, a request write-up per big account, the board memo, meeting notes and specs. |

The trigger presets in `apps/server/src/dev/demo-presets.ts` use the same people, email addresses, and chat channels as the seed. A triggered email from Ben or Nina appears in the existing contact’s history as a new thread: the [sandbox delivery](../../apps/server/src/dev/demo-mail.ts) assigns a fresh provider thread ID to each email rather than replying to an existing mail thread.

Every timestamp is relative to the moment the seed ran. `demo:up` seeds once and snapshots; `demo:reset` restores that snapshot byte for byte (checksums are identical), so the data ages in real time: "2 hours ago" becomes "yesterday" the next day and today's calendar slides into the past. It stays convincing for the rest of the day it was seeded. On a later day run `bun run demo:reset --reseed` once, which reseeds against the new "now" and retakes the snapshot; plain `demo:reset` is fine between takes after that.

File bodies live in the LocalStack attachments bucket, not the database, and are written once at seed time. The bucket handling belongs to the demo triggers work (#594): `demo:reset` keeps the bucket and `--reseed` recreates it before seeding, so files open after either kind of reset.

## Ports and overrides

| Variable | Default |
| - | - |
| `DEMO_WEB_PORT` | 3040 |
| `DEMO_SERVER_PORT` | 3041 |
| `DEMO_GMAIL_PORT`, `DEMO_GMAIL_CONTROL_PORT` | 3042, 3043 |
| `DEMO_SLACK_PORT`, `DEMO_SLACK_CONTROL_PORT` | 3044, 3045 |
| `DEMO_GITHUB_PORT` | 3046 |
| `DEMO_DATABASE` | `avazal_demo` |
| `DEMO_STATE_DIR` | `.e2e/demo` |

## Triggers

Fire events into the open app: incoming mail (with classification and an optional scripted draft), chat messages, replies, DMs, reactions, typing or edits, calendar invitations, agent runs, and a GitHub merge. The triggers exercise the normal app pipelines against local providers; a seeded or scripted event is not proof of live provider behavior. See [the trigger paths and their limits](triggers-design.md).

The controls live in the app:

- **`/dev/demo`** (http://127.0.0.1:3040/dev/demo): Next message, a scenario picker with Play/Stop, every preset grouped by surface, and a log of what fired. It fits a small window, so the Avazal Demo controls window embeds it. With focus in the panel, `N` fires the next message and `P` plays or stops.
- **Overlay**: in the signed-in app, `⌘⇧D` (`Ctrl+Shift+D`) toggles a floating copy of the panel for single-screen demos; `Esc` or ✕ hides it. It only exists in dev builds and only shows when the demo API answers, so it never appears outside `DEV_SANDBOX`.

The CLI is a thin wrapper over the same API:

| Command | What it does |
| - | - |
| `bun run demo:trigger --list` | Lists presets and scenarios. |
| `bun run demo:trigger <preset>` | Fires one preset, e.g. `email-investor`, `slack-customers`, `slack-react-eyes`. |
| `bun run demo:trigger next` | Fires the next step of the active scenario, or the next default email. |
| `bun run demo:trigger story <name>` | Picks a scenario and plays it, e.g. `investor-follow-up`. |
| `bun run demo:trigger scenario <name>` / `play` / `stop` / `state` | Steps a scenario by hand. |

Presets and scenarios live in one file, `apps/server/src/dev/demo-presets.ts`. The API is `/api/dev/demo/*` on the demo server with `DEV_SANDBOX` on. Keep the listener on loopback; the [guard checks request metadata, not the socket peer](triggers-design.md#local-api).

## Demo app

**Avazal Demo** is the control surface for the demo. Install it once; after that, demos run from the app and never need a terminal.

### Install once

```sh
bun run demo:install
```

It builds the desktop app from this checkout and puts **Avazal Demo.app** in `~/Applications`, with a green Avazal icon and the repository path baked in, so it shows up in Spotlight and can stay in the Dock. Running it again (after a `git pull`, say) rebuilds only what changed and replaces the app in place. If Avazal Demo is open, it is quit first.

To pull main and rebuild in one step, run `bun run demo:update` (`/update-local` runs it too). It fast-forwards this checkout to `origin/main`, keeping uncommitted edits, runs `demo:install`, then restarts the demo stack and Avazal Demo in the background if they were running. It changes nothing when Avazal Demo is the app in front, when the checkout isn't on `main`, when local `main` has unpushed commits, or when uncommitted edits touch files the new commits change; it says why instead.

### Use the app

- **Open Avazal Demo.** If the demo stack isn't running, the app starts it (`scripts/demo/demo.sh up`) and shows each step: database, demo data, server, web app, sign-in. It then signs in as `charlie@avazal.test` and opens the inbox. If the stack is already up, it just signs in.
- **Demo ▸ Reset Demo (⌘⇧R)** runs `demo.sh reset`, clears the app's cookies, storage and cache in place, signs back in and reloads. No relaunch; about 5 seconds.
- **Demo ▸ Reset with Fresh Dates** runs `demo.sh reset --reseed`, for when relative dates have drifted.
- **Demo ▸ Next Message (⌘⇧N)** fires the next step of the selected scenario, or the next default email. **Demo ▸ Scenario** picks a scenario; **Play Scenario** and **Stop Scenario** run it on a timer. These use the [trigger API](#triggers) and are greyed out while it isn't reachable.
- **Demo ▸ Show Demo Controls (⌘⇧C; ⌘⇧D is kept for the in-page trigger overlay)** opens a small always-on-top window with the stack status (Starting, Running, Error) and Reset buttons. Drag it to a second screen: it is a separate window and is excluded from screen capture, so it never shows up in a recording of the main window. Below the buttons it embeds the web trigger panel (`/dev/demo?embedded=true`: always dark, no title of its own, no horizontal scroll down to the 320px minimum width). If the panel can't load, it says live triggers are coming and points to the Demo menu.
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
8. **Check the controls.** Press ⌘⇧C. Success: a small *Demo controls* window opens on top, with a green **Running** dot and **Reset demo**. Press ⌘⇧N in the main window; a new email arrives in the inbox within a few seconds.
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
- **Test-org sign-in.** It signs in by calling the demo server's `/api/dev/sign-in` itself. Demo mode turns on only when the app runs from source with `AVAZAL_DEMO_ROOT` set, the route only exists with `DEV_SANDBOX` on and uses the same [loopback guard](../../apps/server/src/routes/dev/loopback-guard.ts). Keep the server bound to loopback. Clicking **Sign in** after a sign-out signs in as the test org the same way.

### Terminal fallback

| Command | What it does |
| - | - |
| `bun run demo:desktop` | Builds the app when the source changed and opens Avazal Demo, which starts the stack itself. Works on Linux too. |
| `bun run demo:desktop quit` | Quits Avazal Demo and leaves the stack running. |

Extra arguments are passed to Electron. For example, `bun run demo:desktop --remote-debugging-port=9333` lets you drive or record the app over CDP. `apps/desktop/e2e/specs/32-demo-sign-in.spec.ts` covers sign-in, the Demo menu and its live triggers, the controls window, the in-place reset and Stop Demo and Quit.
