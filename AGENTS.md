# Agent notes

## Architecture

[The Ledger plan](docs/ledger/plan.md) is the source of truth for the Ledger MVP and the one-site migration. The destination is one web app in `apps/web`: the Ledger dashboard at `/` and Workspace at `/w`, with separate Workspace and Ledger APIs. Workspace features and provider settings stay in place until the plan calls for a migration.

## Workspace chat design

- Paper is the source of truth for the chat UI: file "Charlie 2", page "Avazal run". When a decision changes, update the board first, then the spec in `docs/design/*-spec.md`, then the code. Specs never override boards.
- Each section has a spec (`shell-nav`, `sidebar`, `home-screens`, `conversation`, `side-panes`, `composer`, `dialogs`, `preferences`, `states`) with a **Data** table: the API routes each board reads and writes. Anything drawn without an API is marked "Parked" on the board and listed under Gaps.
- Replaced boards move to the "Avazal run · superseded" page; don't delete them.
- The "00 · Avazal run · index" board tracks every surface's status (Built ✓, Design ✓ · build, Old design, No design, Not in code).
- Paper's desktop MCP server runs locally at `http://127.0.0.1:29979/mcp` (streamable HTTP). Read values with `get_jsx` / `get_computed_styles`, never from screenshots.

## Model judges

In Ledger code, code gathers facts and candidates and Jev judges what a message means: no time windows, text regexes, "latest one" heuristics or fixed importance ranks. See principle 7 in [principles](docs/ledger/principles.md) and the [principle-model-judges](.claude/skills/principle-model-judges/SKILL.md) checklist.

## Product controls

Use the shared dropdown/menu components for product choices. Do not use native `<select>` menus in application UI.

## Checks

`bun run check` (Ultracite, the comment ratchet and the judgements ratchet), `bun run typecheck`, `bun run knip`, `bun run test`. Workspace chat UI work previews on `/dev/chat` in light and dark.

Checks and tests run in local and cloud agent environments, never on GitHub Actions. Actions only deploys the server and web and publishes desktop releases (`.github/workflows/deploy-server.yml`, `.github/workflows/deploy-web.yml`, `.github/workflows/desktop-release.yml`). Do not add workflows that lint, typecheck, test, audit or run e2e, and do not gate deploys on them. Agents deploy with the [deploy](.agents/skills/deploy/SKILL.md) skill, using Infisical secrets and the AWS and Vercel APIs directly, never by dispatching these workflows.

## Desktop QA

Do not launch visible Electron QA on Charlie's working desktop. AeroSpace workspace rules and `showInactive()` did not prevent focus disruption. Use headless browser and command-line checks here; run native Electron verification in a separate desktop session or VM. Do not restart the installed app while Charlie is working.

## End-to-end validation

Read [cloud-e2e](.claude/skills/cloud-e2e/SKILL.md) before running or fixing e2e tests. In a fresh cloud session use `bash scripts/cloud/setup.sh` for tooling. The hermetic tiers (`bun run test:e2e`, `bun run test:e2e:desktop`, `bun run test:integration`) need no Docker or secrets. Use `bash scripts/cloud/session.sh` only for tiers that need credentials.
