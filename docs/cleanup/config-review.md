# Config and repository cleanup review

[Ledger plan §14–16](../ledger/plan.md#14-separating-the-workspace-from-the-ledger) defines the migration target: one web app with Ledger at `/`, Workspace at `/w`, and separate APIs. This cleanup changes neither routes nor features. The protected Ledger areas, its docs, and paths owned by active PRs #1255, #1257 and #1260 are out of scope.

## Root config, tooling and deploy

| Surface | Verdict and evidence |
| --- | --- |
| `biome.jsonc` | Removed `!packages/ui/src/components/blocks`: no tracked files, directory, or other references. The remaining exclusions still cover generated, fixture, or vendored inputs. |
| `turbo.json`, `knip.json`, `tsconfig.scripts.json` | Removed `infra/**/*.ts` from task inputs, Knip's script project and script typechecking. No tracked TypeScript lives in `infra/`; its scripts use Shell, with JSON and YAML inputs. Kept `scripts/**/*.ts` and the workspace tasks. |
| `package.json`, `scripts/` | No deletions. Build/dev/start/check/test/prepare invoke real workspaces, tasks and the Husky hook; `test:scripts` discovers boundary, comment, deploy-filter and path tests. Preview/cloud/E2E helpers are used by project setup, managed Preview and test tiers. DB, demo and docs commands execute setup, migration, seed, recording and reference generation. Release, main watcher, benchmarks/evals, skill sync and codemods are supported manual tools; lack of a scheduler or automation caller is not proof of abandonment. In particular `perf:typecheck` is intentionally reachable through its root alias. |
| `docker-compose.yml`, `docker/localstack/` | Keep Postgres and LocalStack: `db:up` starts both, and the E2E harness reuses them when available. Postgres holds app state; LocalStack supplies SQS, KMS and S3. Compose mounts `create-keys.sh`, `create-resources.py` and `resources.json`; the isolated harness also uses the resource manifest. |
| `patches/effect@3.22.3.patch` | Keep. The manifest and lockfile pin and apply it, and the server Docker build copies it. The installed ESM/CJS files have the patched fast path; the unpatched pinned package does not. |
| `infra/` | Keep. Provisioning and deploy shell, health/alarms/backup and queue redrive tools, migrations, secret attachment code, Slack app manifests, and Axiom monitor config still have a live target or documented operational use. Nothing was applied or deployed. |
| GitHub workflows | Keep `deploy-server.yml:deploy` (Workspace API/App Runner), `deploy-web.yml:deploy` (web on Vercel: `avazal` and `avazal-demo`) and `desktop-release.yml:release` (Electron). No orphan job targets a removed app. |

## Environment variables

**Removed: three E2E-only names.** No checked-in deployment config sets them. Only tracked names and wiring were inspected; no account, remote secret store, provider settings, or secret values were queried.

| Name | Reader/setter evidence | Verdict / checked-in deploy setter |
| --- | --- | --- |
| `RAMP_START_PER_DAY` | Only exported by `scripts/e2e/stack-env.sh`; no reader. | Removed. Checked-in deploy setter: none. |
| `RAMP_WORKDAY_START_HOUR` | Only exported by the same E2E helper; no reader. | Removed. Checked-in deploy setter: none. |
| `E2E_RAMP_PER_DAY` | Only read as the input to the dead export. | Removed with the exports. Checked-in deploy setter: none. |
| `CLAUDE_ROUTINE_TOKEN`, `CLAUDE_ROUTINE_ID` | Only documented in the change-request migration record; no runtime readers. | Already retired in source. No explicit checked-in deploy setter; App Runner references may survive remotely. |
| `.env.example` | Each name maps to a tracked consumer, including dynamically named OAuth credentials, queue names and AWS endpoints; several override local defaults. | Keep; not every local example is a production setting. |
| Runtime schema and SDK keys | Effect Config (including dynamic names), Vite/browser configuration, auth, Postgres, AWS/queues/crypto, and provider clients use these inputs. Empty or injected keys can select a provider or fallback; SDKs may read env through their default chain. | Keep active keys; not finding a literal setter is insufficient. |
| Cloud credentials and deploy bridges | `scripts/cloud/secrets.ts` feeds session setup and test commands. `infra/deploy-server.sh` imports SSM names dynamically and preserves current secret references. `deploy-web.yml` pulls Vercel environment configuration. | Keep; key presence in a remote environment is unknown, not absent. |
| Test and developer keys | E2E stack helpers, fake configurations, script entrypoints, local Compose, and test harnesses set/read overrides that may not be present in production. | Keep those contracts; their supported test/manual consumers are enough. |

The audit traced direct env reads, Effect Config declarations, shell reads/exports, examples, manifests and tool/SDK readers. In particular, `packages/auth/src/config.ts` composes provider keys from prefixes, `packages/jobs/src/job-queue-config.ts` builds queue names, and `packages/config/src/config.ts` constructs AWS endpoint names. None should be inferred dead by literal search alone. After the E2E export removal, a tracked-source search for the three ramp names outside this review has no matches.

## Constants and templates

| Item | Verdict and evidence |
| --- | --- |
| `BUDGETED_TEMPLATES` | Best match for the requested “const template list.” This is not dead: delivery checks it and `receipt-store.ts` uses it in a budget query. Derived it from the public agent template literals plus `urgent`; the wider stored notice schema uses that same prefix. Membership, order, title map and receipt consumers are unchanged. |
| `AGENT_NAMES`, `SETTING_SECTIONS` | Removed: neither export had a tracked caller. The connectable harness list, key-agent names, and request/response settings schemas are still used. |
| MIME Base64 width | Shared the existing width of 76 between the attachment size estimator and MIME encoder so both use the same wrap boundary. |
| Viewable access levels | Derived the chat subset from the schema and reused it in the server and web fallback; owners still get all levels, in the original order, and the browser fallback remains unchanged. |
| Other template lists | Keep MCP resource templates (generated from scoped operations), Electron app/context menu templates (different consumers), Slack featured-workflow actions (provider data, no local catalog), generated chat fixtures and demo presets (dev preview and scenario runners). |
| Adjacent presets | Keep shared reminders, computed send-later times, search/status choices and initial list fields. A separate weekday consolidation would need explicit preservation of Monday-first display and Sunday-first schema order; it is not included here. |

## Documentation

- Updated README, AGENTS and CLAUDE to distinguish the current Workspace checkout from the one-site target and to describe the actual E2E setup. DESIGN now scopes Workspace Paper references and points to the live pane spec instead of the unused generic SidePanel and missing contact-card path. Removed the record strip and warm-up meter guidance for the retired sending-health UI; kept the live progress component guidance.
- Removed superseded feature expansion and obsolete labels, backtest and deploy-toggle work from the active TODO; retained actionable Workspace maintenance. The label and sending-health removals are recorded in migrations `0084_drop_labels.sql` and `0083_drop_deliverability.sql`.
- Marked Workspace strategy, Slack rollout, task queue, Claude-projects, overnight ambient, drafting, mail send/sync, layout parity, shared pages and Wrap docs historical. Retained their links and rollout evidence instead of deleting paths.
- Corrected the canvas runbook against the server refresh and browser invalidation path; retained the dated benchmarks and marked the earlier sync baseline as historical. Recorded the daily access-event prune and one-minute trigger tick from `infra/server.sh` without asserting their live status. Scoped the still-used trigger context guide to Workspace.
- Kept accepted ADRs, the Autumn provisioning, encryption, infra-owner and local desktop runbooks, and protected plan dependencies such as public API, MCP and trust docs. The real-Slack tier is implemented, but this audit does not certify the current test session.

## Proposed cuts — not implemented

- Exclude standalone Slack-parity expansion, ambient customer tracking, a separate task queue, bespoke Claude captains and Gmail drafting expansion from the **Ledger MVP roadmap**. This does not retire existing Workspace features, provider integrations, auth callbacks or deep links.
- Retire duplicate Workspace trigger paths only after [phase 11](../ledger/plan.md#phase-11-workspace-triggers-move-to-the-ledger) migrates each trigger kind and its callers.

## Skill candidates — not deleted

- Consider folding `effect-best-practises` into the Effect guidance after carrying over unique advice and updating references in the Gmail, Slack and trigger plans. The `.agents` and `.claude` copies of `effect` and `effect-composition` are byte-identical in this checkout; share the source only if both agent installations can still discover it.
- Re-scope `quality-bar` to Workspace Slack parity or remove it as a global release gate. Keep `update` and `update-local` for the active desktop release and local app scripts. No dangling skill symlinks were found. Skill use cannot be inferred from tracked references alone.
