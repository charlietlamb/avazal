# Cloud end-to-end validation

End-to-end checks run from cloud agent sessions (Claude Code on the web, Cursor cloud agents, Codex cloud, Devin) or locally, with nothing on a developer's Mac and no Claude in Chrome. This is the runbook for environment setup and recovery.

## Tiers

| Tier | What | Command | Where | Secrets | Network |
| - | - | - | - | - | - |
| T0 static | `check`, `typecheck`, unit tests | `bun run check`, `bun run typecheck`, `bun run test` | Anywhere | None | Registry only |
| T1 hermetic | Web specs, Electron specs, integration tests on a private Postgres and moto | `bun run test:e2e`, `bun run test:e2e:desktop`, `bun run test:integration` | Any Linux or macOS box | None | Loopback only, enforced |
| T2 contract | Gmail, Calendar and Slack fakes compared with the real APIs, decoded with the app's schemas | `bun run test:contract` | Claude Code cloud | `dev/e2e` | googleapis.com, slack.com |
| T3 real Slack | Avazal QA against `avazal.slack.com` | `bun run test:real-slack` | Isolated test session | `dev/e2e` | slack.com |
| T4 macOS | Visible Electron on a Namespace macOS Devbox | `node scripts/e2e/mac.ts [specs]` | Any box with the `dev/e2e` secrets | `dev/e2e` | Namespace APIs |

## Starting a session

1. [Setup](../../scripts/cloud/setup.sh) installs the workspace's pinned Bun, Node 22, uv, `nsc`, Postgres, xvfb, Electron's system libraries and Playwright Chromium. Run `bash scripts/cloud/setup.sh` from the repo root. It is idempotent and needs no secrets. On macOS it installs Postgres 17 with Homebrew if Postgres 15 or later is not available.
2. For live checks, `bash scripts/cloud/session.sh` needs `INFISICAL_E2E_PROJECT_ID` and proxy auth (`INFISICAL_E2E_PROXY_AUTH=1`), `INFISICAL_E2E_TOKEN`, or the `INFISICAL_E2E_CLIENT_ID` / `INFISICAL_E2E_CLIENT_SECRET` pair. It writes the ignored `.e2e/e2e.env` with mode 600 and logs `nsc` in through Google federation. Hermetic checks need none of this. If setup installed commands not yet on your PATH, run `export PATH="$HOME/.bun/bin:$HOME/.local/bin:$PATH"`.

Provider wiring (select repository `charlietlamb/avazal` explicitly for cloud sessions; a local checkout path is not a cloud repository and cannot fix “No GitHub remote configured”):

- Claude Code cloud: choose the repository and the `avazal-e2e` environment in claude.ai/code, or specify both when starting a cloud session. `.claude/settings.json` runs setup and session bootstrap on `SessionStart` when `CLAUDE_CODE_REMOTE=true`. Inject the Infisical credentials only into environments approved for live providers; allow the destinations for the tiers being run.
- Cursor: `.cursor/environment.json`; secrets in the Cursor dashboard.
- Codex: setup script only. Secrets disappear before the agent phase, so Codex runs T0 and T1.
- Devin: blueprint runs `scripts/cloud/setup.sh`; the three Infisical variables as Devin secrets.
- Agent browsing: `.mcp.json` provides Playwright MCP and chrome-devtools-mcp on a local headless, isolated Chrome. `bun run stack` starts the hermetic stack and prints its URLs.

## Hermetic stack

`apps/web/e2e/stack.sh` does not need Docker. Pass spec names directly to the web and desktop runners, for example `bun run test:e2e 00-preview-auth.spec.ts` (set `AVAZAL_PREVIEW=true` for that spec).

- `scripts/e2e/services.sh` reuses Postgres on 5433 and LocalStack on 4566 when they answer, or `E2E_ADMIN_URL` and `LOCALSTACK_URL` when set. Otherwise it starts a private Postgres (`initdb` into a temp directory, random port, `fsync=off`, `max_connections=300`) and moto. `E2E_SERVICES=private` forces the private pair. Each run owns its servers, so worktrees no longer clobber each other or exhaust connections.
- moto runs under waitress (`scripts/e2e/moto-server.py`). Werkzeug, moto's default server, closes every connection, and Bun's HTTP client then hangs on the next request after an error response.
- `packages/testing/scripts/aws-resources.ts` creates queues with dead-letter queues, the attachments bucket and the KMS alias through the AWS SDK, and prints the queue URLs. No `aws` CLI, and no hardcoded LocalStack account id.
- Ports are picked free unless overridden, for example by `E2E_SERVER_PORT` and `E2E_WEB_PORT`. Use `E2E_KEEP_DB=1 E2E_RUN=<name>` on a retained Postgres service to inspect a test's database; private Postgres is still torn down when the runner exits.
- Set `E2E_LOG_DIR` to keep server, web, and fake logs after teardown. Inspect logs for secrets and private content before sharing. The [desktop runner](../../apps/desktop/e2e/run.sh) gives the build an 8 GiB Node heap unless `NODE_OPTIONS` already sets `--max-old-space-size`; check that override if a build runs out of memory.
- `scripts/e2e/offline-guard.mjs` is preloaded into the server, fakes and web when `E2E_OFFLINE` is not `0`. It rejects `fetch` and sockets to anything but loopback and logs `offline guard blocked …`. Fix the provider wiring to use a fake rather than disabling the guard.
- Electron on Linux runs under `xvfb-run`; `E2E_DESKTOP_VISIBLE` is allowed there because the display is private. `@macos` specs are skipped off macOS.
- `bun run test:integration` runs each package's integration tests in its own process against the same services. To narrow the run, pass a group such as `apps/server` or `packages/chat`, not a filename. An unmatched group can exit successfully without running any tests; check the reported group and test output. Files listed in `scripts/e2e/quarantine.txt` are excluded; `bun run test:quarantine` runs only them.
- Web E2E uses [its own quarantine list](../../apps/web/e2e/quarantine.txt). Playwright tags: `@quarantine` and `@real-slack` are excluded by default (`E2E_QUARANTINE=only`, `E2E_REAL_SLACK=1`); with `CI` set, specs get one retry and flaky ones fail. Remove a quarantine entry once the spec is fixed.

The [mail comparison spec](../../apps/web/e2e/specs/03-comparison.spec.ts) checks visible lines measured from the rendered layout, not `innerText`, against [text goldens](../../apps/web/e2e/golden). The separate [visual spec](../../apps/web/e2e/specs/05-visual.spec.ts) uses macOS light and dark [screenshots](../../apps/web/e2e/visual), is quarantined, and requires `E2E_VISUAL=1` off macOS. Use `--update-snapshots` only for intended rendering changes and review the baseline diff. For layout and navigation regressions, see the [page-performance skill](../../.agents/skills/page-performance/SKILL.md#hunting-layout-shifts) and [performance budgets](../../apps/web/e2e/specs/13-perf-budgets.spec.ts): the tab-switch and thread-open budgets use development baselines with 1.5× headroom, not production timings.

## Secrets

The [contract suite](../../packages/contract/src) can skip live assertions when credentials are missing. Check the output for the named live assertions you need rather than treating an overall pass as proof.

Infisical project `avazal`, environment `dev`, folder `/e2e`. Machine identity `avazal-e2e-cloud` uses Universal Auth (1 hour access tokens, 90 day client secret) with the Viewer role. The free plan has no per-environment roles, so this identity can also read `staging` and `prod`; give its credentials only to environments you would trust with them, or upgrade to scope it to `dev`.

| Key | Purpose |
| - | - |
| `GOOGLE_TEST_CLIENT_ID`, `GOOGLE_TEST_CLIENT_SECRET`, `GMAIL_TEST_REFRESH_TOKEN` | Parity Tester's mailbox, read-only Gmail and Calendar |
| `GCP_SA_KEY_JSON`, `NSC_TENANT_ID`, `NSC_DEVBOX` | Namespace federation and the macOS Devbox |
| `SLACK_E2E_CLIENT_ID`, `SLACK_E2E_CLIENT_SECRET`, `SLACK_JIMBOB_TOKEN` | Avazal E2E Slack app and Jim Bob’s message token |

`scripts/cloud/secrets.ts` writes them to `.e2e/e2e.env`; `scripts/e2e/with-secrets.sh e2e -- <command>` loads them. To check for a key in the file, use `grep -q '^KEY_NAME=' .e2e/e2e.env` with the exact name. Never print matching lines or values; they can span lines. Another path goes to a file named after it: `INFISICAL_E2E_PATH=/ai bun scripts/cloud/secrets.ts` writes `TYPESAFE_API_KEY` and `JEV_MODEL` to `.e2e/ai.env` for the model evals (`scripts/e2e/with-secrets.sh ai -- bun run --cwd packages/ai eval --suite ambient`). The Gmail refresh token was issued by the `avazal-e2e` Google Cloud project, whose OAuth app is published to production without verification, so tokens do not expire after seven days. Slack sends Jim Bob's codes to the same inbox through plus addressing.

## Namespace without a browser login

Revocable tokens (`nsc token create`, `nsrt_…`) can list and start Devboxes but are rejected by the Devbox gateway that carries exec, files and screen, whatever their grants. The gateway accepts only signed tenant JWTs. The working path is OIDC federation:

1. Service account `namespace-e2e@avazal-e2e.iam.gserviceaccount.com`; its key is `GCP_SA_KEY_JSON`.
2. Namespace trust relationship `tr_10ja8gdf2tvt4`: issuer `https://accounts.google.com`, subject `115287231807452871310`, audience `federation.namespaceapis.com`, grants `devbox:*`, `devbox/image:fetch,list,wire`, `instance:get,ssh,exec,dial_host,wait,resume` and `ingress:access`. Without the instance and ingress grants the gateway returns 403.
3. `scripts/e2e/namespace-login.ts` signs a Google ID token for that audience and runs `nsc auth exchange-oidc-token` (default 6 hours, 24 hours maximum).
4. `scripts/e2e/mac.ts` uses `@namespacelabs/sdk` under Node (the SDK's WebSocket gateway fails under Bun). It bundles committed `HEAD` only (not working-tree edits), defaults to `--grep @macos`, runs `scripts/cloud/setup.sh` and the selected specs on the Devbox, saves a desktop screenshot and downloads `test-results` to `apps/desktop/e2e/test-results/mac`. Migrations need Postgres 15 or later (`UNIQUE NULLS NOT DISTINCT`), so `setup.sh` installs `postgresql@17` on a Mac that only has an older one, and `mac.ts` puts it first on the Devbox `PATH`.

Devboxes are private unless created with workspace access. `avazal-e2e-mac` is shared. Never stop or delete it or pass `--stop` when it is the selected Devbox: normal teardown only removes the run's directory, while `--stop` stops the entire box. Use the SDK or `nsc`, not the `devbox` CLI, which ignores the token file. For an expired login, rerun `bash scripts/cloud/session.sh`. If the gateway drops long silent streams with `Premature close`, use short commands with output as `mac.ts` does.

## Real-Slack tier

Run `bun run test:slack-session` before `bun run test:real-slack`. The [real runner](../../apps/desktop/e2e/real-slack/run.sh) requires `SLACK_DEV_APP_CLIENT_ID`, `SLACK_DEV_APP_CLIENT_SECRET`, `SLACK_PARITY_STATE`, and `SLACK_JIMBOB_TOKEN` from `dev/e2e`. It reuses Parity Tester’s saved cookies, user agent, and web client token instead of signing in during the run. It connects through the Dev app’s registered callback on port 3015, switches the owner connection from selected channels to all channels, then exchanges and deletes test messages in `#parity`. Keep the port free and use only the `avazal.slack.com` test workspace and the Parity Tester and Jim Bob accounts.

If the session expired, a person signs in with an email code, not Google sign-in, using `bun apps/desktop/e2e/real-slack/capture.ts parity`. The script verifies the account before saving. Store the state it reports in Infisical as `SLACK_PARITY_STATE` and delete the local state file. Capture `jimbob` into `SLACK_JIMBOB_STATE` when verifying typing; the message token alone does not test typing, and without a second session the spec skips that step. Never automate around a sign-in challenge.

## Risks

- Slack may challenge or revoke sessions used from data-center IPs. Keep T3 runs rare and small, and never retry through a challenge.
- xoxc tokens are not a supported Slack API token type; T3 only repeats what the product does, on test accounts.
- moto differs from AWS in corners. LocalStack stays usable through `LOCALSTACK_URL`. LocalStack images after 2026.03 need an auth token; 4.9 does not.
- The service account key is long-lived. Rotate it with `gcloud iam service-accounts keys create` and delete the old key. A cloud OIDC issuer can replace it where one exists.

The [November 2026 baseline](https://github.com/charlietlamb/avazal/blob/9b790cda55d65b8f954ad59206d32c01e2ad978c/docs/development/cloud-e2e.md#verified-on-3-november-2026) records the original runner validations, platform fixes, and known failures. Use the current quarantine lists and fresh test output for sign-off.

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
