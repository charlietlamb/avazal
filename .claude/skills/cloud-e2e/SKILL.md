---
name: cloud-e2e
description: Run Avazal's end-to-end validation from a cloud agent session (Claude Code cloud, Devin, Codex, Cursor) or locally without Docker. Use when asked to test, verify or QA a change end to end, run web or Electron e2e specs, integration tests, provider contract checks or the macOS Devbox tier, or when e2e setup, secrets or the stack fail.
---

# Cloud end-to-end validation

## Starting a cloud session

Select the repository explicitly and use a configured e2e environment when starting a cloud session. The local working directory is not passed to the cloud runner.

## Bootstrap

Run once per session, from the repo root:

```bash
bash scripts/cloud/setup.sh
bash scripts/cloud/session.sh
export PATH="$HOME/.bun/bin:$HOME/.local/bin:$PATH"
```

- `setup.sh` installs Bun, Node 22, uv, `nsc`, Postgres, xvfb, Electron libraries and Playwright Chromium. Idempotent, no secrets. Claude Code cloud and Devin already run it in their environment setup.
- `session.sh` writes Infisical `dev` `/e2e` secrets to `.e2e/e2e.env` and logs `nsc` in to Namespace through Google federation. It needs `INFISICAL_E2E_PROJECT_ID` plus one of: `INFISICAL_E2E_PROXY_AUTH=1` (Claude Code cloud, token injected by the network-secret proxy), `INFISICAL_E2E_TOKEN` (Devin, Cursor), or `INFISICAL_E2E_CLIENT_ID` and `INFISICAL_E2E_CLIENT_SECRET`. Without them only the hermetic tiers run.
- Keys kept in nested `dev` folders, such as `ANTHROPIC_API_KEY` for the Ledger agent's live run, need a recursive read: `INFISICAL_E2E_PATH=/ INFISICAL_E2E_RECURSIVE=1 bun scripts/cloud/secrets.ts` writes `.e2e/dev.env`.
- Ledger agent live run (real Sonnet 5.5): create a local database, run `agent:bootstrap` against it as `WORKFLOW_POSTGRES_URL`, then `bun run --cwd apps/ledger-api agent:live` with `ANTHROPIC_API_KEY` and `AGENT_DATABASE_URL` set.

## Tiers

| Need | Command | Secrets |
| - | - | - |
| Web specs | `bun run test:e2e [spec files]` | none |
| Electron specs (xvfb on Linux) | `bun run test:e2e:desktop [spec files]` | none |
| Integration tests | `bun run test:integration [apps/server\|packages/<name>]` | none |
| Stack for manual or MCP browsing | `bun run stack` | none |
| Fakes vs real Gmail, Calendar, Slack | `bun run test:contract` | `.e2e/e2e.env` |
| macOS Electron on the Namespace Devbox | `node scripts/e2e/mac.ts [spec files] [--grep @macos]` | `.e2e/e2e.env`, `nsc` login |
| Real Slack: OAuth connect, test user posts, Avazal replies | `bun run test:real-slack` | `.e2e/e2e.env` |
| Is the saved Slack test session still valid | `bun run test:slack-session` | `.e2e/e2e.env` |

Prefer the smallest spec set that covers the change; the full web suite takes 40 minutes locally and longer in cloud VMs.

## How the hermetic stack works

- `apps/web/e2e/stack.sh` starts a private Postgres and moto per run on free ports (`scripts/e2e/services.sh`), seeds data, starts the Gmail/Calendar/AI fake, optional Slack fake, server and web. No Docker. Shared Postgres 5433 and LocalStack 4566 are reused when they answer; `E2E_SERVICES=private` forces private ones.
- The offline guard blocks non-loopback traffic from the server, fakes and web and logs `offline guard blocked <how> to <host>`. A block means a stack variable points at a real provider; point it at a fake instead. `E2E_OFFLINE=0` turns it off.
- `apps/web/e2e/quarantine.txt` lists known failures excluded by default; `E2E_QUARANTINE=only` runs only them. Fixing one means deleting its line. Tags: `@quarantine`, `@real-slack`, `@macos`.

## Real Slack

- Tests reuse a saved browser session for the dedicated parity test account (`SLACK_PARITY_STATE` in Infisical `dev/e2e`): cookies, user agent and the web client token. Nobody logs in during a run, so there is no CAPTCHA.
- `bun run test:real-slack` runs the stack on `http://localhost:3015` (the port expected by the registered callback), connects the configured test workspace through OAuth with the saved session, switches the workspace to import all channels, then exchanges messages in the configured parity channel with a second test account (`SLACK_JIMBOB_TOKEN`) and deletes them. Port 3015 must be free.
- When the session expires, `test:slack-session` says so. A person recaptures it on a Mac with `bun apps/desktop/e2e/real-slack/capture.ts parity` (email code, never Google sign-in; the script refuses any account but the test user), then stores `.e2e/slack-parity-state.json` as `SLACK_PARITY_STATE` and deletes the file.
- Typing in `test:real-slack` needs a second Slack client session: capture the second test account with `bun apps/desktop/e2e/real-slack/capture.ts jimbob` and store it as `SLACK_JIMBOB_STATE`. Without it the typing step records a skip.
- `E2E_LOG_DIR=<dir>` keeps the stack's server, web and fake logs after a run.

## Production AWS, read-only

`.e2e/e2e.env` carries `AWS_READONLY_ACCESS_KEY_ID`, `AWS_READONLY_SECRET_ACCESS_KEY` and `AWS_READONLY_REGION` for the configured read-only IAM identity. The names differ from the standard AWS variables so the hermetic stack keeps talking to its local S3 and SQS. Use them per command:

```bash
set -a; . .e2e/e2e.env; set +a
export AWS_ACCESS_KEY_ID=$AWS_READONLY_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY=$AWS_READONLY_SECRET_ACCESS_KEY AWS_DEFAULT_REGION=$AWS_READONLY_REGION
aws logs filter-log-events --log-group-name "${APP_RUNNER_APPLICATION_LOG_GROUP:?Set the target application log group}" --start-time $(( ($(date +%s) - 900) * 1000 )) --filter-pattern '"level=WARN"'
```

- It can describe and list everything: App Runner services and operations, CloudWatch logs and Logs Insights, metrics, X-Ray, ECR, SQS, S3 listings and IAM.
- It cannot change anything, read S3 objects, secrets, SSM parameters or queue messages, or decrypt with KMS.
- On App Runner, the `service` log group holds deploy and health events; `application` holds server logs.

## Release verification

- Run the repo checks and the smallest end-to-end tier that proves the change. Rerun the affected checks if updating to the target branch brought in changes to the same area.
- Follow the repository’s review and release process. Check `packages/db/drizzle/data-loss.json` before deploying; data-loss migrations require explicit approval and a backup. Keep migrations compatible with the running API so the application can roll back.
- An authorized operator should deploy the compatible API before the dependent web build. Verify the configured API origin’s `/healthz/deep` reports `ok` and the deployed commit as `revision`, then rerun the covering smoke test. Report what was verified and what still needs an operator.
- If real Slack or the macOS Devbox is unavailable, validate with the fake and hermetic tiers and report the missing provider coverage.

## Rules

- Never print secret values. List keys with `grep -oE "^[A-Za-z0-9_]+=" .e2e/e2e.env`; values can span lines.
- Never stop or delete a shared Devbox. `mac.ts` cleans up only its own directory.
- Use only the configured test accounts and test workspace. Never use real users' sessions.
- Do not run `docker compose` from worktrees or touch the `avazal` database.

## Troubleshooting

- Desktop build runs out of memory: `apps/desktop/e2e/run.sh` adds `--max-old-space-size=8192` to the build unless `NODE_OPTIONS` already sets one.
- Devbox calls fail with `Premature close` or dropped streams: cloud egress proxies cut long or silent streams. Keep Devbox calls short and make them print output, as `mac.ts` does.
- `nsc` not logged in: rerun `bash scripts/cloud/session.sh`; the federated token lasts 6 hours.
- Slack sign-in in a browser shows a CAPTCHA: stop and ask a person; never automate around it.
