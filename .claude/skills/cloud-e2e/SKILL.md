---
name: cloud-e2e
description: Run Avazal's end-to-end validation from a cloud agent session (Claude Code cloud, Devin, Codex, Cursor) or locally without Docker. Use when asked to test, verify or QA a change end to end, run web or Electron e2e specs, integration tests, provider contract checks or the macOS Devbox tier, or when e2e setup, secrets or the stack fail.
---

# Cloud end-to-end validation

Runbook and history: `docs/development/cloud-e2e.md`. This skill is the short version.

## Starting a cloud session

Agents starting a cloud session pass `target: "cloud"`, `environment: "avazal-e2e"` and `repository: "charlietlamb/avazal"`. Always name the repository: `cwd` does not apply to cloud sessions, and `~/Documents/avazal` is not a git repository, so without it the app refuses with "No GitHub remote configured". From claude.ai/code pick the `charlietlamb/avazal` repository.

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
| Real Slack: OAuth connect, Jim Bob posts, Avazal replies | `bun run test:real-slack` | `.e2e/e2e.env` |
| Is the saved Slack test session still valid | `bun run test:slack-session` | `.e2e/e2e.env` |

Prefer the smallest spec set that covers the change; the full web suite takes 40 minutes locally and longer in cloud VMs.

## How the hermetic stack works

- `apps/web/e2e/stack.sh` starts a private Postgres and moto per run on free ports (`scripts/e2e/services.sh`), seeds data, starts the Gmail/Calendar/AI fake, optional Slack fake, server and web. No Docker. Shared Postgres 5433 and LocalStack 4566 are reused when they answer; `E2E_SERVICES=private` forces private ones.
- The offline guard blocks non-loopback traffic from the server, fakes and web and logs `offline guard blocked <how> to <host>`. A block means a stack variable points at a real provider; point it at a fake instead. `E2E_OFFLINE=0` turns it off.
- `apps/web/e2e/quarantine.txt` lists known failures excluded by default; `E2E_QUARANTINE=only` runs only them. Fixing one means deleting its line. Tags: `@quarantine`, `@real-slack`, `@macos`.

## Real Slack

- Tests reuse a saved browser session for Parity Tester (`SLACK_PARITY_STATE` in Infisical `dev/e2e`): cookies, user agent and the web client token. Nobody logs in during a run, so there is no CAPTCHA.
- `bun run test:real-slack` runs the stack on `http://localhost:3015` (the Avazal Dev Slack app's registered callback), connects `avazal.slack.com` through OAuth with the saved session, switches the workspace to import all channels, then exchanges messages in `#parity` with Jim Bob (`SLACK_JIMBOB_TOKEN`) and deletes them. Port 3015 must be free.
- When the session expires, `test:slack-session` says so. A person recaptures it on a Mac with `bun apps/desktop/e2e/real-slack/capture.ts parity` (email code, never Google sign-in; the script refuses any account but the test user), then stores `.e2e/slack-parity-state.json` as `SLACK_PARITY_STATE` and deletes the file.
- Typing in `test:real-slack` needs a second Slack client session: capture Jim Bob with `bun apps/desktop/e2e/real-slack/capture.ts jimbob` and store it as `SLACK_JIMBOB_STATE`. Without it the typing step records a skip.
- `E2E_LOG_DIR=<dir>` keeps the stack's server, web and fake logs after a run.

## Production AWS, read-only

`.e2e/e2e.env` carries `AWS_READONLY_ACCESS_KEY_ID`, `AWS_READONLY_SECRET_ACCESS_KEY` and `AWS_READONLY_REGION` for the IAM user `avazal-agent-readonly`. The names differ from the standard AWS variables so the hermetic stack keeps talking to its local S3 and SQS. Use them per command:

```bash
set -a; . .e2e/e2e.env; set +a
export AWS_ACCESS_KEY_ID=$AWS_READONLY_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY=$AWS_READONLY_SECRET_ACCESS_KEY AWS_DEFAULT_REGION=$AWS_READONLY_REGION
aws logs filter-log-events --log-group-name /aws/apprunner/avazal-server/6bc328205ced486baf2b9dd8d7fdb11c/application --start-time $(( ($(date +%s) - 900) * 1000 )) --filter-pattern '"level=WARN"'
```

- It can describe and list everything: App Runner services and operations, CloudWatch logs and Logs Insights, metrics, X-Ray, ECR, SQS, S3 listings and IAM.
- It cannot change anything, read S3 objects, secrets, SSM parameters or queue messages, or decrypt with KMS.
- The API runs on App Runner `avazal-server` in `us-east-2`; the `service` log group holds deploy and health events, `application` the server logs.

## Landing on main

Sessions Charlie started land their own work on `main` once confident, with no PR, then keep moving. Change request sessions never do this: they run teammates' text and always stop at a PR.

1. Confident means `bun run fix`, `check`, `typecheck`, `knip` and `test` pass, the smallest e2e tier covering the change passes, and a test proves the behaviour. Otherwise open a PR and say why.
2. Rebase with `git fetch origin main && git rebase origin/main`. Rerun the checks if the rebase brought in changes to the same area.
3. Leave any migration listed in `packages/db/drizzle/data-loss.json` to Charlie: it needs a backup first (`docs/runbooks/deploy-server.md`). Open a PR and stop.
4. Vercel ships web on every push to `main`, and pushes do not deploy the API. If the change has a migration or the web needs new API behaviour, deploy the branch first: `gh workflow run deploy-server.yml --ref <branch>`, watch the run, and confirm `https://api.avazal.com/healthz/deep` reports `ok` with the commit as `revision`. The workflow runs migrations and rolls back the service on failure, but not the migration, so migrations must work with the API already running: add, don't rename or drop.
5. Push with `git push origin HEAD:main`. Never force. If rejected, rebase, rerun the checks and push again, then redeploy if step 4 applied.
6. If the API changed and step 4 did not apply, deploy now: `gh workflow run deploy-server.yml --ref main`, and check `healthz/deep` the same way. If the deploy can't be dispatched from this session, don't stop: follow "Keep moving without Charlie".
7. Validate on `main`: check `healthz/deep` and rerun the smallest covering spec from a fresh `origin/main`.
8. If something broke, `git revert` the commit, push and redeploy. Never reset `main`. Fix migrations forward.
9. Report the commit, migrations, deploy and what was validated, then carry on.

## Keep moving without Charlie

Charlie should never have to paste, relay, click or deploy for a session. Ask him only for product decisions and for the data-loss step above. Anything else that a cloud session can't do goes under `Local follow-ups` in its final report, with the exact commands or text needed, and the session carries on.

- **Deploy won't dispatch.** GitHub Actions may be blocked. Make the web work against both the current and the new API, push to `main`, and list "Deploy the API" under `Local follow-ups`. Migrations must already work with the running API. If the web can't tolerate the old API, open a PR and say why.
- **Design.** Paper only runs on Charlie's Mac. Read `docs/design/*-spec.md` and build from existing components and `DESIGN.md` tokens. Don't wait for boards unless the design itself is the open question: write the states you built into the spec under Gaps and list the boards needed under `Local follow-ups`.
- **Real Slack or the Devbox is unavailable.** Validate with the fake and the hermetic tiers, and say what wasn't covered.

A local session on Charlie's Mac picks up `Local follow-ups` without asking him:

- Deploy with `bash infra/deploy-server.sh` from a clean, current `main` in `~/Documents/avazal/core`. Check for `data-loss.json` entries first, since those need the backup in `docs/runbooks/deploy-server.md`.
- Draw Paper boards in "Charlie 2", update the spec and the index, and push the spec.
- Reach a cloud session by opening its claude.ai link with Claude in Chrome and sending the message there, then confirm it arrived. Cloud sessions don't report back, so read them the same way.
- If a new local session won't start because its folder needs trusting, do the work in the current session. Trusting a folder is Charlie's click.

## Rules

- Never print secret values. List keys with `grep -oE "^[A-Za-z0-9_]+=" .e2e/e2e.env`; values can span lines.
- Never stop or delete the shared Devbox `avazal-e2e-mac`, and never run `devbox` CLI commands against it; other agents use it. `mac.ts` cleans up only its own directory.
- Test accounts only: Parity Tester `charlielambdev@gmail.com`, Jim Bob `charlielambdev+tester2@gmail.com`, workspace `avazal.slack.com`. Never use real users' sessions.
- Do not run `docker compose` from worktrees or touch the `avazal` database.

## Troubleshooting

- Desktop build runs out of memory: `apps/desktop/e2e/run.sh` adds `--max-old-space-size=8192` to the build unless `NODE_OPTIONS` already sets one.
- Devbox calls fail with `Premature close` or dropped streams: cloud egress proxies cut long or silent streams. Keep Devbox calls short and make them print output, as `mac.ts` does.
- `nsc` not logged in: rerun `bash scripts/cloud/session.sh`; the federated token lasts 6 hours.
- Slack sign-in in a browser shows a CAPTCHA: stop and ask a person; never automate around it.
