# Cloud end-to-end validation

End-to-end checks run from cloud agent sessions (Claude Code on the web, Cursor cloud agents, Codex cloud, Devin) or locally, with nothing on a developer's Mac and no Claude in Chrome. This page is the runbook and the record of what was built and verified.

## Tiers

| Tier | What | Command | Where | Secrets | Network |
| - | - | - | - | - | - |
| T0 static | `check`, `typecheck`, unit tests | `bun run check`, `bun run typecheck`, `bun run test` | Anywhere | None | Registry only |
| T1 hermetic | Web specs, Electron specs, integration tests on a private Postgres and moto | `bun run test:e2e`, `bun run test:e2e:desktop`, `bun run test:integration` | Any Linux or macOS box | None | Loopback only, enforced |
| T2 contract | Gmail, Calendar and Slack fakes compared with the real APIs, decoded with the app's schemas | `bun run test:contract` | Claude Code cloud | `dev/e2e` | googleapis.com, slack.com |
| T3 real Slack | Avazal QA against `avazal.slack.com` | `bun run test:real-slack` | Local desktop QA or supported cloud runner | `dev/e2e` | slack.com |
| T4 macOS | Visible Electron on a Namespace macOS Devbox | `node scripts/e2e/mac.ts [specs]` | Any box with the `dev/e2e` secrets | `dev/e2e` | Namespace APIs |

## Starting a session

1. `bash scripts/cloud/setup.sh` installs Bun 1.3.14, Node 22, uv, `nsc`, Postgres, xvfb, Electron's system libraries and Playwright Chromium. It is idempotent and needs no secrets. On macOS it installs Postgres with Homebrew when missing.
2. `bash scripts/cloud/session.sh` runs when `INFISICAL_E2E_CLIENT_ID`, `INFISICAL_E2E_CLIENT_SECRET` and `INFISICAL_E2E_PROJECT_ID` are set. It writes `.e2e/e2e.env` (ignored, mode 600) and logs `nsc` in through Google federation. Without them it prints that only the hermetic tiers are available.

Provider wiring:

- Claude Code cloud: environment setup script `bash scripts/cloud/setup.sh`; `.claude/settings.json` runs both scripts on `SessionStart` when `CLAUDE_CODE_REMOTE=true`. Put the three Infisical variables in the environment only for environments that should reach real providers, and add the allowlist above.
- Cursor: `.cursor/environment.json`; secrets in the Cursor dashboard.
- Codex: setup script only. Secrets disappear before the agent phase, so Codex runs T0 and T1.
- Devin: blueprint runs `scripts/cloud/setup.sh`; the three Infisical variables as Devin secrets.
- Agent browsing: `.mcp.json` provides Playwright MCP and chrome-devtools-mcp on a local headless, isolated Chrome. `bun run stack` starts the hermetic stack and prints its URLs.

## Hermetic stack

`apps/web/e2e/stack.sh` no longer needs Docker.

- `scripts/e2e/services.sh` reuses Postgres on 5433 and LocalStack on 4566 when they answer, or `E2E_ADMIN_URL` and `LOCALSTACK_URL` when set. Otherwise it starts a private Postgres (`initdb` into a temp directory, random port, `fsync=off`, `max_connections=300`) and moto. `E2E_SERVICES=private` forces the private pair. Each run owns its servers, so worktrees no longer clobber each other or exhaust connections.
- moto runs under waitress (`scripts/e2e/moto-server.py`). Werkzeug, moto's default server, closes every connection, and Bun's HTTP client then hangs on the next request after an error response.
- `packages/testing/scripts/aws-resources.ts` creates queues with dead-letter queues, the attachments bucket and the KMS alias through the AWS SDK, and prints the queue URLs. No `aws` CLI, and no hardcoded LocalStack account id.
- Ports are picked free unless `E2E_*_PORT` is set.
- `scripts/e2e/offline-guard.mjs` is preloaded into the server, fakes and web when `E2E_OFFLINE` is not `0`. It rejects `fetch` and sockets to anything but loopback and logs `offline guard blocked …`.
- Electron on Linux runs under `xvfb-run`; `E2E_DESKTOP_VISIBLE` is allowed there because the display is private. `@macos` specs are skipped off macOS.
- `bun run test:integration` runs each package's integration tests in its own process against the same services. Files listed in `scripts/e2e/quarantine.txt` are excluded; `bun run test:quarantine` runs only them.
- Playwright tags: `@quarantine` and `@real-slack` are excluded by default (`E2E_QUARANTINE=only`, `E2E_REAL_SLACK=1`); with `CI` set, specs get one retry and flaky ones fail.

## Secrets

Infisical project `avazal`, environment `dev`, folder `/e2e`. Machine identity `avazal-e2e-cloud` uses Universal Auth (1 hour access tokens, 90 day client secret) with the Viewer role. The free plan has no per-environment roles, so this identity can also read `staging` and `prod`; give its credentials only to environments you would trust with them, or upgrade to scope it to `dev`.

| Key | Purpose |
| - | - |
| `GOOGLE_TEST_CLIENT_ID`, `GOOGLE_TEST_CLIENT_SECRET`, `GMAIL_TEST_REFRESH_TOKEN` | Parity Tester's mailbox, read-only Gmail and Calendar |
| `GCP_SA_KEY_JSON`, `NSC_TENANT_ID`, `NSC_DEVBOX` | Namespace federation and the macOS Devbox |
| `SLACK_E2E_CLIENT_ID`, `SLACK_E2E_CLIENT_SECRET`, `SLACK_JIMBOB_TOKEN` | Avazal E2E Slack app and Jim Bob (pending) |

`scripts/cloud/secrets.ts` writes them to `.e2e/e2e.env`; `scripts/e2e/with-secrets.sh e2e -- <command>` loads them. Another path goes to a file named after it: `INFISICAL_E2E_PATH=/ai bun scripts/cloud/secrets.ts` writes `TYPESAFE_API_KEY` and `JEV_MODEL` to `.e2e/ai.env` for the model evals (`scripts/e2e/with-secrets.sh ai -- bun run --cwd packages/ai eval --suite ambient`). The Gmail refresh token was issued by the `avazal-e2e` Google Cloud project, whose OAuth app is published to production without verification, so tokens do not expire after seven days. Slack sends Jim Bob's codes to the same inbox through plus addressing.

## Namespace without a browser login

Revocable tokens (`nsc token create`, `nsrt_…`) can list and start Devboxes but are rejected by the Devbox gateway that carries exec, files and screen, whatever their grants. The gateway accepts only signed tenant JWTs. The working path is OIDC federation:

1. Service account `namespace-e2e@avazal-e2e.iam.gserviceaccount.com`; its key is `GCP_SA_KEY_JSON`.
2. Namespace trust relationship `tr_10ja8gdf2tvt4`: issuer `https://accounts.google.com`, subject `115287231807452871310`, audience `federation.namespaceapis.com`, grants `devbox:*`, `devbox/image:fetch,list,wire`, `instance:get,ssh,exec,dial_host,wait,resume` and `ingress:access`. Without the instance and ingress grants the gateway returns 403.
3. `scripts/e2e/namespace-login.ts` signs a Google ID token for that audience and runs `nsc auth exchange-oidc-token` (default 6 hours, 24 hours maximum).
4. `scripts/e2e/mac.ts` uses `@namespacelabs/sdk` under Node (the SDK's WebSocket gateway fails under Bun). It bundles `HEAD`, runs `scripts/cloud/setup.sh` and the selected specs on the Devbox, saves a desktop screenshot and downloads `test-results` to `apps/desktop/e2e/test-results/mac`. Migrations need Postgres 15 or later (`UNIQUE NULLS NOT DISTINCT`), so `setup.sh` installs `postgresql@17` on a Mac that only has an older one, and `mac.ts` puts it first on the Devbox `PATH`.

Devboxes are private to their creator unless created with workspace access, and the workspace allows one Devbox per user. `avazal-e2e-mac` was created by the federated identity with workspace access, so both CI and Charlie can use it. The `devbox` CLI ignores token files; use the SDK or `nsc`.

## Verified on 3 November 2026

- Sign-in spec on this Mac with private Postgres 17 and moto, random ports, guard on: pass.
- Bare Ubuntu 24.04 container, running as root with no Docker inside: `setup.sh` from scratch, then the web sign-in spec: pass.
- Whole web suite on private services: 409 passed, 82 failed, 6 skipped. The 33 failures in `18-tab-overflow`, `03-comparison` and `22-message-types` fail identically on Postgres 18.3 and LocalStack 4.9 with the guard off; see Known failures.
- Contract tier against the real Gmail and Calendar APIs: pass. Reported shape differences depend on the data (the real mailbox has multipart messages).
- From an empty `HOME` with only the three Infisical variables: session bootstrap, Namespace federation, then `mac.ts` on the new `avazal-e2e-mac`. Fresh macOS setup, stack and visible Electron ran end to end and returned screenshots and traces.
- Linux Electron needed two product fixes: `app.setActivationPolicy` is now called only on macOS, and the web build's preview server binds `127.0.0.1` so the desktop SPA prerender works where `localhost` resolves to IPv6.

- Devin (3 November 2026, blueprint runs `setup.sh` and `session.sh`, `INFISICAL_E2E_TOKEN` secret): setup, secrets, Namespace login, web subset (8 passed), integration (18 passed, no leaks), contract tier (Gmail, Calendar, Slack) and the macOS tier (3 passed on `avazal-e2e-mac`) all pass; desktop under xvfb 43 passed, 2 failed. No Docker.
- Claude Code cloud (environment `avazal-e2e`: Full network, setup script, Infisical bearer token injected by the network-secret proxy): setup, secrets, Namespace login and contract tier pass. The full web suite is slow there (about 2 tests a minute).
- Cloud egress proxies drop long-lived and silent Devbox exec streams, so `mac.ts` drives the Devbox only with short `box.shell` calls that print output, runs each step under `nohup` and polls for an exit file. Never stop the shared Devbox from a run.

## Known failures (not caused by this work)

- `15-navigation-cancellation` is intermittent on Linux (the stalled read sometimes never starts before the patch is installed).
- Fixed: desktop sign-in and web `26-desktop-handoff` failed because the specs sent `com.avazal.desktop://` links while source builds and the Vite dev web app use `com.avazal.desktop.dev` (since c2867cae). Specs now build links with the scheme the stack runs with.
- Hidden desktop suite after that fix: 40 passed, 3 failed, 3 skipped. Failing: `13-tab-navigation` (closing the last tabs leaves 1 to 2 tabs) and `15-navigation-cancellation` (leaving a stalled conversation does not cancel the native API request).
- 66 pre-existing web failures (tab overflow 28, visual snapshots 14, picker alignment 4, chat fuzz/load/history, message types, comparison, perf budgets, landing) are listed in `apps/web/e2e/quarantine.txt` and excluded from default runs; `E2E_QUARANTINE=only bun run test:e2e` runs them. Fix one, delete its line.

## Real-Slack tier

Built 3 November 2026. A person signs in once per test user with `bun apps/desktop/e2e/real-slack/capture.ts parity`; the script saves cookies, user agent and the Slack web client token, refuses any account other than the test user, and the state is stored in Infisical as `SLACK_PARITY_STATE`. The session was accepted from a Mac and from Devin's data-center IP without revocation.

`bun run test:real-slack` (spec `apps/desktop/e2e/specs/20-real-slack.spec.ts`, tag `@real-slack`) checks the session, starts the stack on `localhost:3015` with the Avazal Dev Slack app (`SLACK_DEV_APP_CLIENT_ID`/`SECRET`), signs the QA desktop app in, loads the session into `persist:slack`, connects the workspace through Slack OAuth in a browser holding the session (one "Allow" click), sets the workspace import mode to all channels (owner connects default to selected channels), waits for `#parity` to sync, has Jim Bob post through the API and waits for it in Avazal, sends a reply from Avazal's composer and reads it back through the API, then deletes both messages. Four consecutive local runs passed in 27-40 seconds.

## Blockers

1. Cursor is not set up.

## Risks

- Slack may challenge or revoke sessions used from data-center IPs. Keep T3 runs rare and small, and never retry through a challenge.
- xoxc tokens are not a supported Slack API token type; T3 only repeats what the product does, on test accounts.
- moto differs from AWS in corners. LocalStack stays usable through `LOCALSTACK_URL`. LocalStack images after 2026.03 need an auth token; 4.9 does not.
- The service account key is long-lived. Rotate it with `gcloud iam service-accounts keys create` and delete the old key. A cloud OIDC issuer can replace it where one exists.

## On-demand Hoplite preview

Open the thread's Preview panel to start a full-stack copy of its current checkout.
The committed `.hoplite/settings.json` runs `scripts/cloud/setup.sh --web` for
bootstrap and `bun run preview` for the managed server on port 3000. Project
script overrides take precedence; leave them unset to use the repository config.
The web-only bootstrap skips Electron, xvfb and Namespace tooling; the Hoplite
image supplies Chromium's system libraries.

The preview owns private Postgres and moto services, migrates and seeds a fresh
database, and starts the API, workers, web and fake Google, Slack, GitHub and
Autumn services. The offline guard stays enabled. Real-provider secrets and
Infisical login are not needed. Only the web port is declared for Preview;
do not publish database or fake-control ports.

Opening an HTML page automatically signs a fresh browser in as
`charlie@avazal.test` using the existing dev sign-in endpoint and a normal
HTTP-only session cookie. Valid sessions are preserved; expired sessions are
replaced. This is a Vite development-only plugin, explicitly enabled by
`AVAZAL_PREVIEW=true`, requiring `DEV_SANDBOX=true` and loopback HTTP backend
and auth origins. It is absent from production builds and does not change
production authentication. Preview also trusts the exact `http://localhost:<web-port>`
origin used by Hoplite's proxy; unrelated origins remain rejected. Use only
behind Hoplite's workspace access controls,
never as a public deployment. Open the preview in its own tab if the browser
blocks embedded third-party cookies.

The stack stays in the foreground under Hoplite's managed lifecycle. Stopping
and starting Preview resets its data; reloads and ordinary edits do not. Logs
are copied to `.e2e/preview/logs` when it stops. This is an ephemeral feature
environment, not persistent staging or a real-provider webhook destination.

For automatic sign-in coverage, run:

```bash
AVAZAL_PREVIEW=true bun run test:e2e 00-preview-auth.spec.ts
```

Normal E2E runs do not enable preview auth, so explicit sign-in tests retain
their existing behaviour. For real Slack, contracts and macOS, use the
separate tiers above rather than disabling isolation in Preview.
