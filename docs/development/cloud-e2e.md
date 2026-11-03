# Cloud end-to-end validation

Every end-to-end check must run from a cloud agent session (Claude Code on the web, Cursor cloud agents, Codex cloud, Devin, GitHub Actions) with nothing on Charlie's Mac and no Claude in Chrome. This document is the plan. Nothing here is implemented yet except the spikes noted under "Verified facts".

## Summary

- Almost everything runs in a hermetic Linux tier that needs no secrets, no Docker and no network: a private Postgres, `moto_server` in place of LocalStack, the existing Gmail, Calendar, Slack and AI fakes, web specs in headless Chromium and Electron specs under `xvfb-run`. This is the tier agents run on every change.
- A nightly contract tier checks the fakes against the real Gmail and Slack APIs with test accounts, so the fakes cannot drift silently.
- A small real-Slack smoke tier (a handful of specs, nightly or manual) runs the Avazal QA build against the test workspace with a stored test-user session. The counterpart user posts through the Slack Web API with an app token, not a second browser.
- macOS is a rare, manual tier on the `avazal-dev` Namespace Devbox, reached through the Namespace TypeScript SDK with a scoped, revocable token. It is not on the default path.
- Namespace can be driven without a browser login: `nsc token create` issues scoped tokens up to 365 days, and GitHub Actions can federate with OIDC. The `devbox` CLI (v0.0.205) does not accept a token file; the SDK and `nsc` do.

## Current state

What exists on `main` today, and what blocks cloud runs.

| Piece | State | Blocks cloud? |
| - | - | - |
| `apps/web/e2e/stack.sh` | Per-run database, queue prefix, bucket and ports; starts the Gmail/Calendar/AI fake, optional Slack fake, server and web. | Needs Postgres on 5433 and LocalStack on 4566; falls back to `docker compose up`. Hardcodes the LocalStack account id `000000000000` in queue URLs. Needs `psql`, `aws` and `lsof`. |
| `apps/web/e2e/playwright.config.ts` | 74 specs, one worker, no retries, `forbidOnly` in CI, traces on failure. | No tags, no quarantine, no sharding. |
| `apps/desktop/e2e/run.sh` | Builds the QA bundle and reuses `stack.sh`; 19 specs; hidden windows; visible mode only when `NSC_INSTANCE_ID` is set. | `scripts/dev-app.sh` is macOS-only (`ditto`, `PlistBuddy`, `codesign`). Several specs assert macOS behaviour (`02-native`, `09-background-focus`, native video). |
| `packages/gmail-fake`, `packages/slack-fake` | In-process fakes with control ports; AI classification fake is served from the Gmail control port. | No contract tests against the real APIs. |
| `docker-compose.yml` | Postgres 18.3 and LocalStack 4.9 (SQS, KMS, S3). | LocalStack now requires an auth token and the free tier is non-commercial ([LocalStack 2026.03 release](https://blog.localstack.cloud/localstack-for-aws-release-2026-03-0/)). |
| `.github/workflows/ci.yml` | `check`, `build`, `typecheck`, `test`. No end-to-end job. | Account blocked by billing. |
| `.husky/pre-commit` | Runs fix, check, typecheck, knip and the whole unit suite. | Slow for agents; out of scope here. |
| Offline guard | None. Fake URLs are set by environment, but nothing fails a run that reaches a real host. | Leaks would go unnoticed. |

## Audit of the draft design

| Draft | Verdict | Change |
| - | - | - |
| Cloud Linux runs the whole stack with every external faked | Right. Matches Google's hermetic server pattern ([Google Testing Blog](https://testing.googleblog.com/2012/10/hermetic-servers.html)); ephemeral hermetic environments measurably cut flakiness ([ICST 2023](https://conf.researchr.org/details/icst-2023/cciw-2023-papers/3/How-we-use-Hermetic-Ephemeral-Test-Environments-at-Google-to-reduce-Test-Flakiness)). | Keep. Add an offline guard so the claim is enforced. |
| Assumes Docker for Postgres and LocalStack | Wrong premise both ways. Claude Code cloud and Cursor do have Docker ([Claude Code cloud environments](https://code.claude.com/docs/en/cloud-environments), [Cursor cloud agent setup](https://cursor.com/docs/cloud-agent/setup)); Codex probably does not ([OpenAI community](https://community.openai.com/t/codex-docker-in-docker-in-environment-setup/1272369)). LocalStack is now gated by an auth token. | Drop Docker from the test path entirely: private `postgres` process plus `moto_server`. One path for every provider and for worktrees on the Mac. |
| Fakes only | Gap. Nothing proves the fakes still match Gmail and Slack. | Add a nightly contract tier ([Fowler, ContractTest](https://martinfowler.com/bliki/ContractTest.html)) that does not block merges. |
| Visible Electron on a leased macOS Devbox as a standard tier | Overbuilt. Electron runs fine under Xvfb on Linux ([Electron, headless CI](https://www.electronjs.org/docs/latest/tutorial/testing-on-headless-ci)), and an Xvfb display is better isolation than hidden accessory windows. | Linux `xvfb-run` is the default desktop tier. macOS only for native painting, focus and menu checks, triggered by hand. |
| Chrome with per-test-user profiles on the Devbox over CDP | Overbuilt and risky. Agents can run headless Chrome next to the stack in their own sandbox (Claude Code cloud ships Chrome for Testing). `connectOverCDP` is lower fidelity than `connect` and an exposed endpoint hands over the OS user ([Playwright BrowserType](https://playwright.dev/docs/api/class-browsertype)). | Drop. Agents use Playwright MCP or chrome-devtools-mcp against local headless Chrome. The only remote CDP target is the Electron QA app on the Devbox, bound to loopback and reached through the SDK's authenticated port forward. |
| Export and import `persist:slack` cookies (`d` + xoxc) | Mechanism fine, framing risky. xoxc is not a supported API token ([Slack API terms](https://slack.com/terms-of-service/api)), but reading it from the web session is how Avazal desktop already works, so the real tier must exercise it. | Store a Playwright-format storage state for the test user only, sealed in Infisical, loaded into `persist:slack` by the QA app. Refresh by scripted email-code login only when it expires, never per run. |
| Two browser clients (Avazal as Parity Tester, Slack web as Jim Bob) | Overbuilt. | Jim Bob posts and reads through the Slack Web API with a user token from a Slack app installed in the test workspace. One browser, not two. |
| Read the Slack login code with a read-only Gmail token | Will break weekly. Gmail scopes on an OAuth app in Testing status expire after 7 days ([Google Cloud help](https://support.google.com/cloud/answer/15549945)). | Use an Internal app in a Workspace org, a published app, or a mailbox outside Google (see open decisions). Never script Google's own sign-in page. |
| One Infisical `e2e` scope with one machine identity | Too broad. | No secrets for the hermetic tier. Separate identities per tier with short token TTLs ([Infisical Universal Auth](https://infisical.com/docs/documentation/platform/identities/universal-auth), [Infisical GitHub OIDC](https://infisical.com/docs/documentation/platform/identities/oidc-auth/github)). |
| No flake policy | Gap. Known flakes: push-changes, first-run, calendar p95, chat-surfaces-api. | Tags, quarantine project, `--fail-on-flaky-tests` on the hermetic tier ([Playwright CLI](https://playwright.dev/docs/test-cli), [Flaky tests at Google](https://testing.googleblog.com/2016/05/flaky-tests-at-google-and-how-we.html)). |

## Tiers

| Tier | What | Where | Trigger | Secrets | Network |
| - | - | - | - | - | - |
| T0 static | `check`, `typecheck`, unit tests | Any provider, GitHub Actions | Every change | None | Package registry only |
| T1 hermetic | Web specs, Electron specs under Xvfb, integration tests, each run on its own Postgres and moto | Any Linux provider; Mac worktrees too | Every change agents make; PR gate once CI runs | None | Loopback only, enforced |
| T2 contract | Fake-versus-real request and response checks for Gmail, Calendar and Slack methods the app uses | Claude Code cloud or GitHub Actions | Nightly, and on changes to `packages/*-fake` | `e2e-contract` identity | Allowlist: googleapis.com, slack.com |
| T3 real Slack | 3 to 5 smoke specs: sign in, import, send, receive, edit, in `#parity` | Linux under Xvfb | Nightly and manual | `e2e-slack` identity | Allowlist: slack.com, slack-edge.com, Infisical |
| T4 macOS | Native painting, focus, menus, video capture on the QA bundle | `avazal-dev` Namespace Devbox | Manual, before desktop releases | `e2e-namespace` identity | Namespace APIs |

T1 is the tier that matters: it covers almost everything and has no credentials to leak, so it can run on every provider, including Codex where secrets disappear after setup.

## Components, in order

Estimates are focused working days for one engineer or agent.

### 1. Docker-free stack (T1) — 2 days

- `scripts/e2e/postgres.sh`: if `E2E_ADMIN_URL` answers, use it as today; otherwise `initdb` a cluster in the run's work directory with whatever `postgres` 16 or newer is on `PATH`, start it on a free port with `fsync=off`, `max_connections=300`, and stop it on exit. Each run has its own server, which removes worktree clobbering and `max_connections` exhaustion.
- `scripts/e2e/aws.sh`: if `LOCALSTACK_URL` answers, use it; otherwise start `moto_server` (`uvx --from 'moto[server]' moto_server -p <port>`) on a free port. Verified on 3 November 2026: the existing `create-queues.sh` and `create-buckets.sh` work unchanged against moto (FIFO queue, DLQ redrive, send and receive, bucket and CORS). `create-keys.sh` needs one change: moto ignores LocalStack's `_custom_id_` tag, so create the key, read back its id, then create the alias.
- `stack.sh`: pick free ports instead of fixed defaults, get queue URLs with `get-queue-url` instead of the hardcoded `000000000000` account, and never call `docker compose`.
- Offline guard: a Bun preload, enabled when `E2E_OFFLINE=1`, that rejects `fetch` and socket connections to anything but loopback and logs the host. Set it in `stack.sh` for server, fakes and web.

Acceptance: `bun run test:e2e` passes on a Linux box with no Docker daemon and no internet after `bun install`; two runs in parallel from two worktrees both pass; the offline guard fails a spec that calls a real host.

### 2. Cloud setup script and provider configs — 1 day

- `scripts/cloud/setup.sh`: install Bun 1.3.14 if missing, `bun install --frozen-lockfile`, `bunx playwright install --with-deps chromium`, `apt-get install -y xvfb postgresql postgresql-contrib awscli` where missing, `uv` for moto. Idempotent, under 5 minutes so Claude Code caches it.
- Provider files below. Acceptance: a fresh session on each of Claude Code cloud, Cursor and Codex runs `bun run test:e2e -- 01-sign-in.spec.ts` green without manual steps.

### 3. Linux Electron under Xvfb — 2 days

- `dev-app.sh`: add a Linux branch that uses the Electron binary directly with a QA user-data directory and app name; pass `--no-sandbox` only when running as root.
- `apps/desktop/e2e/run.sh`: on Linux, wrap in `xvfb-run -a --server-args="-screen 0 1920x1080x24"` and allow `E2E_DESKTOP_VISIBLE` (an Xvfb display is private). Keep the `NSC_INSTANCE_ID` gate on macOS.
- Tag macOS-only specs `@macos` and skip them on Linux. Check the `EnableNodeCliInspectArguments` fuse stays on for the QA build ([Playwright Electron](https://playwright.dev/docs/api/class-electron)).

Acceptance: all non-`@macos` desktop specs pass under Xvfb in a cloud session; video and traces land in `apps/desktop/e2e/test-results`.

### 4. Tags, quarantine and sharding — 1 day

- Tags: `@smoke` (under 2 minutes, run first), `@macos`, `@real-slack`, `@quarantine`.
- Default project uses `grepInvert: /@quarantine|@real-slack|@macos/`; a `quarantine` project runs the rest with `retries: 2` and never gates.
- Hermetic runs pass `--fail-on-flaky-tests`; new specs are proven with `--repeat-each 5` before they leave quarantine.
- Integration tests: run per package through Turbo with one database per package, so one slow suite cannot cascade timeouts.
- Move push-changes, first-run, calendar p95 and chat-surfaces-api into quarantine with an owner and an issue each.

Acceptance: default run is green three times in a row on a cloud box; quarantine list lives in one file and is reported per run.

### 5. Agent browser tooling — 0.5 day

- Project `.mcp.json` entries for Playwright MCP and chrome-devtools-mcp, both launching local headless Chrome with an isolated profile. No `--cdp-endpoint` to remote hosts. Playwright MCP is not a security boundary ([playwright-mcp](https://github.com/microsoft/playwright-mcp)); chrome-devtools-mcp config must not be agent-writable ([configuration](https://github.com/ChromeDevTools/chrome-devtools-mcp/blob/main/docs/configuration.md)).
- `bun run stack` (alias to `stack.sh` with a `sleep infinity` tail) so an agent can bring the stack up and explore it.

Acceptance: an agent in a cloud session can start the stack and drive the web app with either MCP server.

### 6. GitHub Actions job — 0.5 day, after billing is fixed

- `e2e` job: setup script, T1 web and desktop, upload traces. Optional: run on a Namespace runner (`runs-on: namespace-profile-default`), which also gives the job a Namespace identity without any secret ([Namespace GitHub federation](https://namespace.so/docs/federation/github-actions.md)).

Acceptance: PRs show the T1 result as a required check.

### 7. Contract tier (T2) — 3 days

- For each Gmail, Calendar and Slack method the app calls, a contract spec issues the same request to the fake and to the real API with test accounts, and compares the response shape with the Effect schemas the app already decodes with.
- Gmail and Calendar use the test mailbox's OAuth refresh token; Slack uses the test app's user token.
- Failures open an issue; they do not block merges.

Acceptance: a nightly run produces a pass or a list of drifted methods; deliberately breaking one fake field is caught.

### 8. Real-Slack smoke (T3) — 3 days

- `scripts/e2e/slack-session.ts`: loads the sealed storage state from Infisical into `persist:slack` before the QA app starts. If `auth.test` fails, runs the email-code login in the QA app's Slack window, reads the code from the test mailbox, and writes the new storage state back. At most one login a day; on a CAPTCHA or a security challenge, stop and report instead of retrying.
- Jim Bob is a Slack app user token: the spec posts, edits and reacts through the Web API and asserts what Avazal shows, then Avazal sends and the spec reads it back through the API.
- Only Parity Tester and Jim Bob in `#parity` (`C0CBU6N0XKK`) on `avazal.slack.com` (`T0CB9435L4X`). Every message carries the run id and is deleted at the end.

Acceptance: 3 to 5 `@real-slack` specs pass nightly for a week without a manual login.

### 9. macOS tier (T4) — 2 days

- `scripts/e2e/mac.ts` using `@namespacelabs/sdk`: acquire `avazal-dev`, upload the checkout as a git bundle, exec the setup and `E2E_DESKTOP_VISIBLE=1 bun run --cwd apps/desktop test:e2e --grep @macos`, take desktop screenshots, download `test-results`, release.
- Postgres and moto run on the Devbox itself (no reverse tunnels). For exploratory QA, start the QA app with `--remote-debugging-port` bound to loopback and expose it to the agent only through the SDK's authenticated port forward.

Acceptance: from a cloud session with only `NSC_TOKEN_FILE` set, the script runs the `@macos` specs and returns screenshots and traces.

Total: about 15 days, of which components 1 to 5 (about 6.5 days) deliver cloud-only validation for nearly every change.

## Namespace authentication

### Verified facts (3 November 2026)

- `nsc auth` supports `exchange-oidc-token` (any registered OIDC issuer, tokens up to 24 hours), `exchange-circleci-token`, `exchange-aws-cognito-token`, `generate-dev-token`, `issue-id-token` and `trust-relationships add|list|remove|update`. `nsc token create` issues revocable tokens with `--grant` JSON, `--expires_in` up to 365 days, and `--token_file` ([nsc token create](https://namespace.so/docs/reference/cli/token-create)).
- Tokens are consumed through `NSC_TOKEN_FILE` (a path to the JSON file, not the raw token). The TypeScript SDK reads `NSC_TOKEN_FILE`, then `/var/run/nsc/token.json`, then the user login ([SDK authentication](https://namespace.so/docs/reference/typescript-sdk/devbox/authentication.md)).
- Devbox permissions are `devbox: activate, create, expire, fetch, list, update` and `devbox/image: expire, fetch, list, wire` ([Permissions](https://namespace.so/docs/security/permissions.md)).
- Spike: created a 1-hour token with only `{"resource_type":"devbox","resource_id":"*","actions":["list","fetch"]}`, then with an empty `HOME` and no user login:
  - `@namespacelabs/sdk` 1.5.2 `createDevboxClient().devboxes.iterate()` listed `avazal-dev`.
  - `nsc list` authenticated and was denied (no `instance` grant), as expected.
  - `devbox list` (CLI v0.0.205) answered "not logged in": the Devbox CLI ignores `NSC_TOKEN_FILE` today.
  - The token was revoked straight after.
- GitHub Actions: install the Namespace GitHub app on the org from the Federation page, give the job `id-token: write`, and use `namespacelabs/nscloud-setup`. Jobs on Namespace runners get a workload token with no setup ([GitHub Actions federation](https://namespace.so/docs/federation/github-actions.md)). Other OIDC issuers need registering with Namespace support ([OpenID Connect federation](https://namespace.so/docs/federation/openid)).

### What this means

- Cloud agents (Claude Code, Cursor, Codex, Devin): a revocable workspace token with devbox grants, stored in Infisical, written to a file at session start and passed as `NSC_TOKEN_FILE`. Drive the Devbox through the SDK script, not the `devbox` CLI.
- GitHub Actions: OIDC federation, no stored token.
- Not yet verified: the exact grants `acquire`, `exec`, SSH and port forwarding need. Start with `devbox` actions `["*"]` on `resource_id` `*`, record which calls succeed, then narrow.

## One-time setup for Charlie

1. Namespace: run once on the Mac (already logged in):
   `nsc token create --name e2e-cloud-agents --description "cloud e2e, macOS tier" --expires_in 30d --grant '{"resource_type":"devbox","resource_id":"*","actions":["*"]}' --token_file /tmp/nsc-e2e.json`
   Store the file contents as `NSC_TOKEN_JSON` in Infisical `e2e-namespace`, then delete the file. Rotate with `nsc token refresh` or recreate monthly. Install `nsc` with `curl -fsSL https://get.namespace.so/cloud/install.sh | sh`.
2. Namespace, when GitHub Actions runs: Federation page, Connect Organization, install the app on `charlietlamb/avazal` (or the core repo).
3. Infisical: create environment `e2e` with folders `/contract`, `/slack`, `/namespace`; three machine identities (`e2e-contract`, `e2e-slack`, `e2e-namespace`) with Universal Auth, read-only on their folder, access token TTL 1 hour, client secret TTL 90 days. Add a GitHub OIDC auth method to each when Actions is back.
4. Slack test workspace: create a Slack app in `avazal.slack.com`, install it as Jim Bob with `chat:write`, `channels:history`, `reactions:write`; store the user token in `/slack`.
5. Test mailbox: decide how the Slack login code is read (open decision 1) and create that credential once.
6. Slack session: run the QA app once, sign in as Parity Tester with the email code, and let `slack-session.ts` seal the storage state into `/slack`. After this the tier refreshes itself.
7. Cloud providers: put only the Infisical client id and secret for the tiers each provider may run into its secret store (below).

## Secrets layout

| Infisical path (env `e2e`) | Keys | Identity | Used by |
| - | - | - | - |
| none | none | none | T0, T1 |
| `/contract` | `GMAIL_TEST_REFRESH_TOKEN`, `GOOGLE_TEST_CLIENT_ID`, `GOOGLE_TEST_CLIENT_SECRET`, `SLACK_TEST_USER_TOKEN` | `e2e-contract` | T2 |
| `/slack` | `SLACK_PARITY_STORAGE_STATE` (sealed), `SLACK_JIMBOB_TOKEN`, `SLACK_CODE_MAILBOX_*` | `e2e-slack` | T3 |
| `/namespace` | `NSC_TOKEN_JSON` | `e2e-namespace` | T4 |

Rules: test accounts and the test workspace only; nothing from Charlie's own sessions; no plain-text passwords anywhere (Slack and Google logins are email-code or OAuth); storage states are credentials and stay out of git and artifacts ([Playwright authentication](https://playwright.dev/docs/auth)); traces from T3 are scrubbed of cookies before upload.

## Provider configuration

### Claude Code cloud

- Environment: setup script `bash scripts/cloud/setup.sh`. Network: Trusted for T0 and T1; a Custom allowlist adding `slack.com`, `*.slack.com`, `*.slack-edge.com`, `oauth2.googleapis.com`, `gmail.googleapis.com`, `app.infisical.com`, `*.namespaceapis.com`, `get.namespace.so` for environments that run T2 to T4. Postgres 16 and Chrome for Testing are preinstalled; the setup cache is rebuilt about weekly ([Claude Code cloud environments](https://code.claude.com/docs/en/cloud-environments)).
- `.claude/settings.json` `SessionStart` hook: when `CLAUDE_CODE_REMOTE` is set, run `scripts/cloud/session.sh`, which logs in to Infisical if a client id is present and writes `NSC_TOKEN_FILE`.
- Environment variables are visible to anyone using the environment, so keep separate environments for T1-only and real-provider work.

### Cursor cloud agents

`.cursor/environment.json`:

```json
{
  "install": "bash scripts/cloud/setup.sh",
  "start": "bash scripts/cloud/session.sh",
  "terminals": []
}
```

Secrets go in the Cursor dashboard and are injected at agent start ([Cursor setup](https://cursor.com/docs/cloud-agent/setup)).

### Codex cloud

Setup script `bash scripts/cloud/setup.sh`; agent internet access off. Secrets are removed before the agent phase ([Codex cloud environments](https://learn.chatgpt.com/docs/environments/cloud-environment)), so Codex runs T0 and T1 only.

### Devin

Blueprint runs `scripts/cloud/setup.sh` into the snapshot; Infisical client id and secret as Devin secrets ([Devin blueprints](https://docs.devin.ai/onboard-devin/environment/blueprints)). Treat Docker as unavailable.

### GitHub Actions

`e2e` job on `ubuntu-latest` (or a Namespace runner) for T1 on every PR; scheduled workflow for T2 and T3 with `id-token: write` and `Infisical/secrets-action` OIDC login; T4 by `workflow_dispatch` with `namespacelabs/nscloud-setup`.

## Risks

- Slack may challenge or revoke a session used from data-center IPs. Mitigation: one login a day at most, stop on any challenge, keep T3 small and non-gating.
- xoxc use is outside Slack's supported token types. It is the product's own mechanism, so T3 only repeats what the product does, on a test account; volume stays at a few dozen calls a night.
- Fakes drift. Mitigation: T2.
- moto differs from AWS and LocalStack in corners (KMS custom key ids already). Mitigation: T1 asserts behaviour through the app, and the existing LocalStack path stays available when `LOCALSTACK_URL` is set.
- Postgres version skew: compose uses 18.3, cloud images ship 16. Migrations only need `pg_trgm` today; add a check that fails on server versions the app does not support.
- Namespace token is long-lived (30 days). Mitigation: devbox-only grants, Infisical access token TTL 1 hour, rotation, and OIDC once Actions runs.
- GitHub billing lock may also stop self-hosted or Namespace runners. Unverified; until fixed, cloud agents are the only runner.

## Open decisions

1. Slack login-code mailbox: (a) Google Workspace test user with an Internal OAuth app, no 7-day expiry; (b) published OAuth app on a gmail.com mailbox; (c) a catch-all address on a domain with an email worker that stores the code, no Google at all. Recommendation: (a) if Avazal has a Workspace org, otherwise (c).
2. Keep `avazal.slack.com` or move to a Slack Developer Program sandbox (free, 8 users, archived after a month idle on Basic, [Slack sandboxes](https://docs.slack.dev/tools/developer-sandboxes/)). Recommendation: keep the existing workspace; nightly T3 keeps it active anyway.
3. Ask Namespace whether the `devbox` CLI will honour `NSC_TOKEN_FILE`. If it does, the SDK script shrinks to a few CLI calls.
4. Whether T1 should become a required check on PRs once Actions or Namespace runners work.

## First implementation step

Component 1: make `stack.sh` Docker-free with a private Postgres and `moto_server`, free ports, `get-queue-url`, and the offline guard. It unblocks every provider, fixes worktree clobbering and `max_connections` exhaustion, and needs no secrets or setup from Charlie.
