---
name: cloud-e2e
description: Run Avazal's end-to-end validation from a cloud agent session (Claude Code cloud, Devin, Codex, Cursor) or locally without Docker. Use when asked to test, verify or QA a change end to end, run web or Electron e2e specs, integration tests, provider contract checks or the macOS Devbox tier, or when e2e setup, secrets or the stack fail.
---

# Cloud end-to-end validation

Runbook and history: `docs/development/cloud-e2e.md`. This skill is the short version.

## Starting a cloud session

Start Claude Code cloud sessions from the repo checkout (`~/Documents/avazal/core` or a `core-*` worktree, remote `charlietlamb/avazal`), never from `~/Documents/avazal`. That parent folder is not a git repository, so the app refuses with "No GitHub remote configured". Agents starting a session pass `cwd` set to the checkout and pick the `avazal-e2e` environment; from claude.ai/code pick the `charlietlamb/avazal` repository.

## Bootstrap

Run once per session, from the repo root:

```bash
bash scripts/cloud/setup.sh
bash scripts/cloud/session.sh
export PATH="$HOME/.bun/bin:$HOME/.local/bin:$PATH"
```

- `setup.sh` installs Bun, Node 22, uv, `nsc`, Postgres, xvfb, Electron libraries and Playwright Chromium. Idempotent, no secrets. Claude Code cloud and Devin already run it in their environment setup.
- `session.sh` writes Infisical `dev` `/e2e` secrets to `.e2e/e2e.env` and logs `nsc` in to Namespace through Google federation. It needs `INFISICAL_E2E_PROJECT_ID` plus one of: `INFISICAL_E2E_PROXY_AUTH=1` (Claude Code cloud, token injected by the network-secret proxy), `INFISICAL_E2E_TOKEN` (Devin, Cursor), or `INFISICAL_E2E_CLIENT_ID` and `INFISICAL_E2E_CLIENT_SECRET`. Without them only the hermetic tiers run.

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

- `apps/web/e2e/stack.sh` starts a private Postgres and moto per run on free ports (`scripts/e2e/services.sh`), seeds data, starts the Gmail/Calendar/People/AI fake, optional Slack fake, server and web. No Docker. Shared Postgres 5433 and LocalStack 4566 are reused when they answer; `E2E_SERVICES=private` forces private ones.
- The offline guard blocks non-loopback traffic from the server, fakes and web and logs `offline guard blocked <how> to <host>`. A block means a stack variable points at a real provider; point it at a fake instead. `E2E_OFFLINE=0` turns it off.
- `apps/web/e2e/quarantine.txt` lists known failures excluded by default; `E2E_QUARANTINE=only` runs only them. Fixing one means deleting its line. Tags: `@quarantine`, `@real-slack`, `@macos`.

## Real Slack

- Tests reuse a saved browser session for Parity Tester (`SLACK_PARITY_STATE` in Infisical `dev/e2e`): cookies, user agent and the web client token. Nobody logs in during a run, so there is no CAPTCHA.
- `bun run test:real-slack` runs the stack on `http://localhost:3015` (the Avazal Dev Slack app's registered callback), connects `avazal.slack.com` through OAuth with the saved session, switches the workspace to import all channels, then exchanges messages in `#parity` with Jim Bob (`SLACK_JIMBOB_TOKEN`) and deletes them. Port 3015 must be free.
- When the session expires, `test:slack-session` says so. A person recaptures it on a Mac with `bun apps/desktop/e2e/real-slack/capture.ts parity` (email code, never Google sign-in; the script refuses any account but the test user), then stores `.e2e/slack-parity-state.json` as `SLACK_PARITY_STATE` and deletes the file.
- Typing in `test:real-slack` needs a second Slack client session: capture Jim Bob with `bun apps/desktop/e2e/real-slack/capture.ts jimbob` and store it as `SLACK_JIMBOB_STATE`. Without it the typing step records a skip.
- `E2E_LOG_DIR=<dir>` keeps the stack's server, web and fake logs after a run.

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
