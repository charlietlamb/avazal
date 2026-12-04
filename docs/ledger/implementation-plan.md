# Avazal ledger: implementation plan

From today to launch. The design is [`design.md`](design.md). Every phase ends at a gate that can be checked. Nothing merges past a failed gate.

## Standards every phase is held to

| Source | Rules that bind |
|---|---|
| `AGENTS.md` | Checks are `bunx ultracite check`, `bun run typecheck`, `bun run knip`, `bun run test`, run locally or in cloud sessions. No GitHub Actions workflow lints, tests or gates deploys. Shared dropdowns, never native `<select>`. No visible Electron QA on Charlie's desktop |
| `effect` skill | Services as `Context.Tag`, implementations as `Layer`. `Config` for env, `Clock` for time, `Schedule` and `Effect.retry` for retries. One `Effect.withSpan` per exported method. `Effect.annotateLogs` with ids, never secrets or payloads. Schema first, types derived. HTTP contracts in a shared package, thin handlers |
| `code-standards` skill | One responsibility per file (`schema`, `errors`, `repository`, `service`, `layer`). Under 150 lines, split before 200. Extend by adding Layers and tagged-union cases. Effect built-ins over hand-rolled code. No barrels, no `utils.ts`. Kebab-case files. Errors named as facts. Spans read `Service.method`. `/* */` comments of three lines at most, only for why. The repo has no `check:comments` script, so reviewers check this rule by hand |
| `charlie` skill | Hardly any `useEffect`. TanStack Form for every form and TanStack Query for server state. One component per file. Composition patterns. shadcn primitives. `cn`. No nested ternaries. Generic parts live in `packages/ui`, and apps compose them |
| `cloud-e2e` skill | Use the smallest tier that covers the change. Migrations are expand-only, and any entry in `data-loss.json` waits for Charlie. Deploy the API by dispatching the workflow, then check `healthz/deep` |

Every PR runs the four checks. A PR that touches UI adds light and dark screenshots from its own app. A PR that touches migrations runs the integration tier against `bun run db:up`.

**Owners.** *Agent* is a cloud session working on a branch. *Charlie* covers consoles, DNS, AWS, Vercel, provider apps and product decisions. *Review* is Charlie reviewing the PR.

## Phase list

**The migration goes first, and the ledger follows.** Phase 1 moves the Workspace to `work.avazal.com` before any ledger build, and its first step is DNS, which Charlie can do today. Phase 0 runs beside it, because the move needs no second issuer. Ledger phases 3 onward start only after phase 1's exit gate.

| # | Phase | Depends on | Can run beside |
|---|---|---|---|
| 0 | Two-issuer OAuth spike and runnable rehearsal | — | 1, 2a |
| 1 | Workspace move to `work.avazal.com`, starting with DNS | — | 0, 2 |
| 2 | Extractions (including the trigger runtime), renames and boundary | 0 (2a), 1 (renames) | 1 |
| 3 | Ledger core: schema, store, Links, Identity, policy | 1 (exit gate), 2 (`db-client`) | 8a |
| 4 | Intake and the GitHub and Slack sources | 3 | 5 |
| 5 | Reads, API, MCP, CLI and docs | 3 | 4 |
| 6 | Triggers on `packages/triggers`: match, chain transitions, fit, webhook action | 4, 2f | 8 |
| 7 | Agent action on Codex, on the moved run lifecycle | 6, 2c, 2f | 8 |
| 8 | Ledger web app | 5, 2d | 6, 7 |
| 9 | Ledger deploy, observability and load test | 3 | 4 to 8 |
| 10 | Launch and retirement of old hosts | 3 to 9 | — |
| 11 | Workspace triggers move to the ledger and their Workspace code is deleted, plus the Linear preset | 10 | — |

## Phase 0: two-issuer OAuth spike

**Goal.** Prove that two Better Auth issuers on one database are isolated before anything moves (B1). Make that proof a repeatable test.

| PR | Owns | Contents |
|---|---|---|
| 0.1 | `packages/accounts` (new), `packages/auth` | Move the Better Auth core into `createAccounts(config)` (sessions, orgs, magic link, Google, linked accounts, OAuth provider). `packages/auth` composes it. No behaviour change |
| 0.2 | `apps/ledger-api` (skeleton), `packages/ledger/src/db` | A ledger server that serves only `/api/auth`, discovery and a `/mcp` stub. The OAuth provider's `schema` maps to `ledger.oauth_*` tables. Own migration journal (`drizzle-ledger`). One `validAudiences` entry, and `resource` required |
| 0.3 | `scripts/e2e/` stack, `apps/web/e2e/specs/97-two-issuers.spec.ts` | The hermetic stack starts both servers on separate loopback hosts (`work.localhost`, `www.localhost`, `api.localhost`), so the rehearsal runs with `bun run test:e2e 97-two-issuers` |

**Tests.** Integration tests against Postgres for each OAuth table set. The e2e spec covers DCR, PKCE, code exchange, refresh and revocation on each issuer, plus these negative cases:

- [ ] A workspace token is refused by the ledger, and a ledger token by the workspace.
- [ ] A workspace code or refresh token redeemed at the ledger fails with `invalid_client` or `invalid_grant`.
- [ ] A token request without `resource`, or with the other product's resource, fails.
- [ ] Signing out on one host leaves the other host's session alive.
- [ ] Each issuer's metadata is at the RFC 8414 path-qualified URL and names its exact issuer.

**Exit gate.** Every case above passes twice in a row in the hermetic tier. `97-two-issuers` joins the default e2e set.

**Rules.** effect: `createAccounts` reads `Config` and is provided as a `Layer`; issuer and resource come from config, never from request headers. code-standards: `accounts` holds only the shared core, and connection plugins are added by composition in `workspace-auth`, not by flags.

**Rollback.** 0.1 is a refactor that reverts cleanly. 0.2 and 0.3 add new code only, and the `ledger.oauth_*` tables hold only test data.

**Charlie.** Nothing.

## Phase 1: Workspace move

**Goal.** The Workspace runs on `work.avazal.com` and `api.work.avazal.com`, every client and provider is moved and proven, and `api.avazal.com` keeps serving the Workspace until phase 10. Nothing here depends on phase 0.

| PR | Owns | Contents |
|---|---|---|
| 1.1 | `packages/schema/src/public/endpoints.ts`, `apps/web/src/lib/site/public-site.ts`, `packages/auth/src/oauth/mcp-provider.ts`, server and web config | Read `API_ORIGIN`, `SITE_ORIGIN` and `DOCS_ORIGIN` through `Config`. Build the resource from config, not from the forwarded host. Allow both audiences while the move runs. Better Auth validates `resource` but doesn't persist it on opaque tokens, so the server tags each opaque token it mints with a digest of its resource, covered by the existing full-token hash (`mcp-provider.ts` `storeTokens`), and `/v1` and `/mcp` reject a foreign audience |
| 1.2 | `apps/web/src/lib/server/proxy.ts`, routing | Behind a flag: app page routes on `www` return 308 to `work.avazal.com`. Auth, OAuth, MCP, callbacks and webhooks are never redirected |
| 1.3 | `apps/desktop` release config, `apps/cli/src/cli-config.ts` | New defaults: `AVAZAL_API_URL` is `https://api.work.avazal.com` and `AVAZAL_WEB_URL` is `https://work.avazal.com` for the desktop, and the CLI defaults to `https://api.work.avazal.com`. Desktop deep links and local MCP forward to the new host. The CLI override stays `AVAZAL_URL` (`packages/schema/src/public/endpoints.ts:13`) |
| 1.4 | `packages/calendar` channels, Gmail push auth | Calendar creates and persists replacement channels on the new address before stopping the old ones, then catches up. Gmail push accepts both OIDC audiences, so the Pub/Sub subscription's endpoint and audience can change later. No Gmail watch renewal is involved |

**Step 0: DNS in Vercel. Charlie can do this now.** New records serve the same deployments as today and change nothing else, so this goes ahead of every other step, including callbacks. The `avazal.com` zone is on Vercel DNS (`dig NS avazal.com` returns `ns1` and `ns2.vercel-dns.com`), and `api.avazal.com` is a CNAME to App Runner. Every record below goes in Vercel → Domains → `avazal.com` → DNS Records, with names relative to `avazal.com`. Don't change the nameservers.

| # | Console action, in this order | Vercel DNS record | Proof |
|---|---|---|---|
| 0.1 | Vercel, Workspace web project: Settings → Domains → add `work.avazal.com` | None by hand: Vercel creates it because it hosts the zone | The project shows "Valid Configuration", and `curl -I https://work.avazal.com` returns the app with a valid certificate |
| 0.2 | App Runner, `avazal-server`: Custom domains → Link domain → `api.work.avazal.com` (or `aws apprunner associate-custom-domain --domain-name api.work.avazal.com`) | The certificate validation `CNAME`s exactly as App Runner lists them, then `CNAME api.work` → the service's `*.awsapprunner.com` domain, the same target `api` uses | `aws apprunner describe-custom-domains` shows `active`, and `curl https://api.work.avazal.com/healthz/deep` returns 200 |
| 0.3 | A Route 53 health check for the new API host, like `ensure_uptime_check` in `infra/alarms.sh:138` (health checks only, not DNS) | — | The check is green |

Rollback: delete the records and unlink the domains. Nothing uses them until step 2.

**Ordered steps.**

| Step | Action | Who | Proof | Rollback |
|---|---|---|---|---|
| 1 | Merge 1.1 and deploy. Both audiences accepted | Agent | `96-mcp-oauth` against both hosts, `healthz/deep` | Revert 1.1 and redeploy |
| 2 | Add every new browser OAuth callback (on `work.avazal.com`) next to the old one, matching each provider's registered URI exactly (matrix below). Signed webhook deliveries are separate and go to `api.work.avazal.com` in step 5 | Charlie | Each console shows both URLs, and the old and new authorize→exchange flows both complete | Remove the new ones |
| 3 | Confirm step 0: `work` and `api.work` serve the same deployments as `www` and `api` | Agent | `curl /healthz/deep` on both API hosts. TLS valid | Remove the domains |
| 4 | Sign-in, connect and MCP on the new hosts only, with old settings untouched | Agent with Charlie's account | Matrix rows 1 to 6 pass on the new host | No action: the old host is untouched |
| 5 | Only after a release that accepts both hosts passes step 4: switch the singleton settings (Slack events and interactivity, GitHub App webhook and setup URL, Linear webhooks and their secret, the Pub/Sub push endpoint and audience). Before changing the canonical auth URL, prove cached-client refresh on both hosts, or drain and re-enroll clients. Then change SSM and Vercel env, and redeploy the API and the web separately | Charlie for settings, Agent for deploys | Matrix rows 7 to 13 receipts | Restore each setting and redeploy only the side that failed |
| 6 | Release the desktop build with 1.3. Set the CLI default. Charlie re-adds MCP clients | Agent for release, Charlie to install | Signed update installs, a deep link opens, local MCP forwards, `avazal whoami` works with and without the override | Old builds keep working on the old host |
| 7 | Turn on the 308 flag from 1.2 | Agent | `www` app routes redirect, and auth and MCP paths on `www` do not | Turn the flag off |

**Cutover matrix (H5).** Each row lists the setting, the proof that the new URL works, and when to roll back. Charlie owns every console. The agent runs each proof and records the receipt in the phase PR.

| # | Setting | Proof | Roll back when |
|---|---|---|---|
| 1 | Google OAuth client: redirect URI and JS origin | Google sign-in on the new host | Sign-in errors |
| 2 | Slack app: redirect URLs (`slack`, `slack-connect`, `slack-signin`) | Slack connect completes | `redirect_uri` mismatch |
| 3 | GitHub OAuth (social login) callback | GitHub sign-in completes | Callback error |
| 4 | GitHub App: callback and setup URL | Install flow returns to the new host | Install lands on the old host |
| 5 | Linear OAuth app callback | Linear connect completes | Callback error |
| 6 | MCP clients (Claude, Cursor) | Discovery, DCR and a tool call on `api.work.avazal.com/mcp` | Discovery fails |
| 7 | Slack events request URL | Slack's URL check passes, and a message arrives | Events stop |
| 8 | Slack interactivity URL | A button click round-trips | 4xx in Slack |
| 9 | GitHub App webhook URL | A "Recent deliveries" 202 (`packages/schema/src/api/chat/webhooks.ts:11`) | Non-202 |
| 10 | Linear webhooks and secret: inventory existing ones per team through the API, then re-create | Webhook delivery 202 | Missing deliveries |
| 11 | Pub/Sub push subscription: endpoint and exact OIDC audience, after the server accepts both audiences | One Gmail push verified and answered 204 | Push 4xx |
| 12 | Calendar watch channels | Replacements persisted before old ones stop, then a catch-up sync | Notifications stop |
| 13 | SSM `avazal/server/core`: `BETTER_AUTH_URL=https://work.avazal.com`, `AUTH_TRUSTED_ORIGINS` gains `https://work.avazal.com`, and `SLACK_REDIRECT_URL` and `GITHUB_APP_REDIRECT_URL` move to the exact `https://work.avazal.com/api/auth/oauth2/callback/…` URIs registered in step 2. Vercel: `AUTH_SERVER_URL=https://api.work.avazal.com`, `BETTER_AUTH_URL=https://work.avazal.com` | `healthz/deep`, sign-in | Either fails |
| 14 | Desktop `AVAZAL_API_URL` and `AVAZAL_WEB_URL`, the CLI default (overridden by `AVAZAL_URL`) and the `AVAZAL_API_URL` Actions variable, all set to the `work` hosts from 1.3 | Step 6 proofs | Update fails |
| 15 | `infra/slack/manifest.prod.yml` | Matches the console | — |

**Rules.** effect: origins read through `Config`, no hard-coded hosts. cloud-e2e: deploy the API by dispatching `deploy-server.yml` and check `healthz/deep`, and keep migrations expand-only. AGENTS.md: no visible Electron QA on Charlie's desktop for the desktop release.

**Exit gate.** Every matrix row has a receipt. `healthz/deep` passes on both API hosts. The cloud e2e specs `96-mcp-oauth` and `73-local-mcp`, plus a Slack fake run, pass against the new hosts. The Workspace MCP on `api.work.avazal.com` lists only Workspace tools. Ledger phases 3 onward start after this gate.

## Phase 2: extractions, renames and boundary

**Goal.** The ledger can be built without importing the workspace, and the rule is enforced by tests (H3, M3).

| PR | Owns | Contents |
|---|---|---|
| 2a | `packages/db-client` (new), `packages/db/src/client.ts` | Generic `makeDatabase(schema)` with the pool, activity, listener and tracing. `packages/db` provides the workspace instance. No behaviour change |
| 2b | `packages/agent-api` (new), `packages/schema/src/public/catalog.ts`, MCP handler | Catalog and MCP handler made generic over any `HttpApi`. The workspace uses it with `PublicApi` |
| 2c | `packages/harnesses` (new), `packages/agents/src/harness` | Cloud harness clients and their schemas move. `agents` depends on `harnesses`. The desktop harness stays |
| 2d | `packages/ui` frames, `apps/web/src/components/shell`, `components/triggers/compose` | Presentational `RailFrame`, `PanelFrame`, `SettingsFrame` and composer field components with prop contracts. Route, pane and tab state stay in the app |
| 2e | Renames: `apps/*` to `workspace-*`, `packages/auth` to `workspace-auth` | Rewrite imports file by file, never with blanket find and replace (code-standards). Update turbo, knip, Dockerfile paths, `deploy-server.yml` and `desktop-release.yml` paths, and `scripts/vercel/ignore-build.sh` |
| 2f | `packages/triggers` (new), `packages/ambient`, `packages/agents/src/services` | Move the generic trigger runtime out of the Workspace (design §8): schedules, the backlog sweeper with lease tokens and its queue port made generic over the job schema (today it is typed to `AmbientJob`, which imports chat and Slack schemas), the run watcher over `RunStore`, `RunWake`, `RunReplies`, connection and session-resolution ports (replacing its `Connections` and `mirrorClient` imports), with `runWhenDue` moved from `@avazal/db/wake` into `db-client`, the idempotent start with a `reserve` hook, and the GitHub reader and matcher. The Workspace imports it and implements the ports. No behaviour change, no copies |
| 2g | `biome.jsonc`, `scripts/boundaries.test.ts` | Ledger import rules with subpath patterns. A transitive dependency allowlist test. A bundle metafile check, wired in once `apps/ledger-api` builds |

**Tests.** The workspace's full checks and the smallest e2e set per PR (shell specs for 2d). A boundary test fixture imports `@avazal/db/schema/chat/x` from a ledger file and must fail. Screenshots of the workspace shell before and after 2d, light and dark, at the same size. For 2f, the ambient and agents unit and integration suites pass unchanged, plus the trigger e2e specs, and `packages/triggers` passes the boundary test. 2f changes no tables and reverts cleanly.

**Rules.** code-standards: rewrite files deliberately for renames, no barrels or re-exports in the new packages, name files after their export. effect: `db-client` owns the pool with `Effect.acquireRelease`, `Config` for its settings. charlie: frames are compound components with prop contracts, and no route or query state in `packages/ui`. For 2f, code-standards: move files rather than copy them, and the ports stay `Context.Tag`s that each app implements as a `Layer`.

**Exit gate.** The specs each PR touches pass, or fail identically in a control run of the same specs on `main` (excluding `apps/web/e2e/quarantine.txt`). The boundary fixture fails as intended. The Vercel preview builds from the new Root Directory. `deploy-server.yml` succeeds from the branch.

**Charlie.** Set the Vercel Root Directory to `apps/workspace-web` when 2e merges, and set it back if 2e is reverted.

## Phase 3: ledger core

**Goal.** `packages/ledger` stores and reads events under the eight invariants.

| PR | Owns | Contents |
|---|---|---|
| 3.1 | `packages/ledger/src/schema/*` | Envelope, ids, refs with `basis`, tagged errors, API request and response schemas. Bounded fields. camelCase |
| 3.2 | `packages/ledger/src/db/*`, `drizzle-ledger/` | `ledger.events` (`seq` identity, JSONB body), `refs`, `sources`, `deliveries`, `match_queue`, `identities`, `keys`, `budgets`, `dedupe`. Indexes from design §4 |
| 3.3 | `packages/crypto/src/scopes/scope.ts`, `infra/server.sh` KMS policy | Add the `ledger:` scope. Grant the ledger role in the KMS policy |
| 3.4 | `packages/ledger/src/store/*` | `EventStore` (append, timeline, chain, search). `visible(viewer)` builder. Keyset cursors with `asOfSeq` |
| 3.5 | `packages/ledger/src/links/*`, `identity/*` | Ref parsing and URL hashing. Identity mapping, `people.find` with `exact` or `candidates`, `people.link` |

**Tests.**

- [ ] Unit: schema bounds (an oversized subject is rejected), link parsing, URL hashing.
- [ ] Postgres: append dedupe and conflicts; `seq` ordering; snapshot pages stay stable while rows are inserted; the type-prefix plan uses the index (`EXPLAIN`).
- [ ] Policy suite: cross-org ids, a hidden intermediate in a chain, counts, the live tail.
- [ ] Crypto: a destroyed `ledger:` scope cannot be opened.
- [ ] Store port: a test fails if any file outside `packages/ledger/src/store/postgres` queries `ledger.events` or `ledger.refs`, so a second store can replace it.

**Rules.** effect: schema first with types derived, `Schema.TaggedError` with status annotations, one `Effect.withSpan` per `EventStore` method, `Clock` for `receivedAt`. code-standards: `schema`, `errors`, `repository`, `service` and `layer` in separate files, `Option` for lookups, errors named as facts (`EventNotFound`).

**Exit gate.** All of the above pass. Every service file is under 150 lines with one span per exported method.

**Migration and rollback.** 3.2 creates the `ledger` schema through its own journal in `packages/ledger/drizzle-ledger`, so it never touches `public.*` or the workspace journal. Before launch the ledger holds only test data, so a bad migration is undone with a forward migration, or by dropping `schema ledger cascade` and re-running the journal on staging. After launch migrations are expand-only and fixed forward, and anything destructive goes in a ledger `data-loss.json` for Charlie. 3.3 widens `KeyScope` additively and reverts cleanly, and the KMS grant is removed by re-running the previous `infra/server.sh`.

**Charlie.** Apply the KMS policy change with `infra/server.sh` after 3.3 merges.

## Phase 4: intake and the GitHub and Slack sources

| PR | Owns | Contents |
|---|---|---|
| 4.1 | `packages/ledger/src/intake/schemes/*` | Standard Webhooks and `github` verifiers over raw bytes, constant time, freshness and replay rules, two-secret rotation |
| 4.2 | `packages/ledger/src/intake/*` | `events.write` (synchronous, per-event results). Raw door: verify, insert delivery, `202`. Map job with leased claims. Limits and atomic source quotas |
| 4.3 | `packages/ledger/src/sources/*` | The `SourceAdapter` port and its `Config` registry keyed by source `kind`. `generic`: JSON-path mapping, 100-event expansion with keys `<delivery id>:<n>`, re-normalisation as `replayed` |
| 4.4 | `packages/ledger/src/sources/github/*` | The `github` adapter over the reader and matcher from 2f, with `verified` refs for PRs, merges and commits |
| 4.5 | `packages/ledger/src/sweeper/*` | The ledger's implementation of the 2f backlog ports over deliveries and match rows. DLQ replay tool with triggers off by default |
| 4.6 | `apps/workspace-server`, `packages/chat-sync` writer | The `slack` adapter, v1: the Workspace's ledger writer with a service credential, positive Slack eligibility, the deletion contract, agent runs, and a 30-day backfill marked `backfill` |

**Tests.**

- [ ] Signature test vectors for each scheme, including a tampered byte, a stale timestamp and a replayed id.
- [ ] Crash tests that kill the worker between delivery insert, wake, append and match-row insert. The sweeper finishes each row once.
- [ ] A different payload under the same key becomes a `conflict`.
- [ ] Quota and rate-limit tests under `TestClock`.
- [ ] The Slack writer skips private, shared, ext-shared and DM conversations, and an unknown privacy flag is excluded.
- [ ] The Slack fake e2e covers edit, delete, privacy change and uninstall.

**Rules.** effect: verify raw bytes before `Schema.decode`, `Schedule` for retries, `Effect.annotateLogs` with `deliveryId` and `sourceId` and never secrets or payloads. code-standards: one file per signature scheme as a pure function, presets as data rather than a new `switch` branch, `Config` for limits.

**Exit gate.** Every test above passes, and a GitHub org webhook sent to a test source on staging lands PRs with `verified` refs.

**Migration and rollback.** New tables and columns (deliveries' state, lease and conflict fields) go in additively through the ledger journal. Rolling back means reverting the PR and redeploying the ledger, and stored deliveries stay valid for the next version to re-normalise. The Slack writer (4.6) sits behind a per-org switch, so it is turned off without a deploy. A bad backfill is undone by destroying that source's key scope, which crypto-shreds its events.

**Charlie's manual steps.** None. The Slack writer stays off for real orgs until launch.

## Phase 5: reads, API, MCP, CLI and docs

| PR | Owns | Contents |
|---|---|---|
| 5.1 | `packages/ledger/src/api/*` | `LedgerApi` groups with scope and risk annotations (design §7). Thin handlers |
| 5.2 | `apps/ledger-api` | HTTP server, `ledger.keys` auth (`avl_`, `avr_`), the MCP route through `agent-api`, discovery |
| 5.3 | `apps/ledger-cli` (generated), `apps/docs` | CLI from the catalog. Mintlify reference from `/v1/openapi.json` |
| 5.4 | Eval set | About 30 real questions with expected chains, scored on staging data |

**Tests.** Contract round-trip: every operation's examples decode through REST, OpenAPI, the MCP tool schema and the CLI. Each scope is refused at every operation it doesn't grant. Responses stay under 8k tokens. The eval scores at least 90%.

**Rules.** effect: contracts live in `@avazal/ledger/schema` and handlers stay thin, behaviour sits in services. code-standards: no hand-written interface duplicates a schema, and the CLI and docs are generated, never copied.

**Exit gate.** The round-trip suite and the scope matrix pass, Claude Code connects to the staging MCP through OAuth, and the eval meets its bar.

**Migration and rollback.** The only new table use is `ledger.keys`, which is additive. Every PR reverts cleanly because the API is not public yet. After launch, contract changes are additive only until a dated version exists.

**Charlie's manual steps.** None. The staging MCP runs on the App Runner default domain from phase 9.

## Phase 6: triggers

| PR | Owns | Contents |
|---|---|---|
| 6.1 | `packages/ledger/src/triggers/match.ts` | Envelope filters and the ledger-only origin filter (runs, backfill, replay) with the causal depth cap. GitHub triggers reuse `githubMatches` from `packages/triggers`, and schedules reuse its slot logic |
| 6.2 | `packages/ledger/src/triggers/chain.ts` | Chain predicates, `trigger_state` and firing on a false-to-true transition, ledger-only because chains exist only here |
| 6.3 | `packages/ledger/src/triggers/fit.ts` | `LanguageModel.LanguageModel` from `@effect/ai-anthropic`, the event as delimited data, a budget reservation first |
| 6.4 | `packages/ledger/src/triggers/ports/*`, `actions/webhook/*` | The ledger's implementations of the `packages/triggers` backlog ports over `ledger.fires`, so fires are leased and swept by the moved sweeper. Standard Webhooks with `webhook-id = fire id`, the egress policy, retry schedule, `dead` state |

**Tests.** A transition fires once, again only after a false, and never on replay. An agent-written event fires no trigger by default, across all triggers. Crash tests at fire insert, wake and send. Egress refuses private IPs, redirects and `http`. The fit check uses a fake model under `TestClock`.

**Rules.** effect: `LanguageModel.LanguageModel` provided by a `Layer`, faked with `Layer.succeed`; `Schedule.exponential` with `jittered` for webhook retries; `Clock` for cool-downs. code-standards: each action is its own module behind a tagged union, so adding the agent action in phase 7 adds a case rather than editing the webhook action.

**Exit gate.** All pass, and a staging trigger fires exactly one webhook to a test receiver across a forced worker kill.

**Migration and rollback.** `triggers`, `trigger_state` and `fires` are new ledger tables, added additively. A global triggers switch in `Config` stops matching without a deploy. Reverting the PR leaves pending fires in place, and the sweeper resumes them on the next deploy. Fires are never deleted.

**Charlie's manual steps.** None.

## Phase 7: agent action on Codex

The run lifecycle is the moved run watcher in `packages/triggers` (2f). This phase adds the ledger's implementations of its ports, not a second runner. Codex is the launch harness because `packages/agents/src/harness/codex/codex-agents.ts` already passes the model (line 78) and secrets (line 87), sends the request id as an `idempotency-key` (line 187), and supports a cursor (line 198) and cancel (line 221). Capy's start ignores the model. No harness looks a run up by request id: every `find` takes a session id.

| PR | Owns | Contents |
|---|---|---|
| 7.1 | `packages/ledger/src/runs/credential/*` | `avr_` issue, scope, expiry and revoke |
| 7.2 | `packages/ledger/src/runs/runner/*` | `AgentRunner.start` over the shared start: persist the request id, send it as the idempotency key, retry an ambiguous start with the same key up to 3 times, store the session id at once and never start again. Budgets and concurrency through its `reserve` hook on `ledger.budgets` |
| 7.3 | `packages/ledger/src/runs/ports/*` | `RunStore`, `RunWake` and `RunReplies` over `ledger.runs`, so the moved watcher leases, renews, streams from the stored cursor and resumes after a crash. `cancel` at 30 minutes |
| 7.4 | `packages/ledger/src/runs/reply/*` | `reply` with preauthorized targets, access recheck, owner-proof or draft, idempotency key or marker check, 3 per run |
| 7.5 | `packages/harnesses` capability matrix test | Secret injection, model choice, cancel, cursor and idempotent start are asserted per harness, plus a staging check that two starts with one key return one session. Only harnesses that pass can be selected |
| 7.6 | `packages/harnesses/src/capy/*` (after launch) | Pass `input.model` on Capy's create, then prove that its `requestId` dedupes repeated creates. Capy becomes selectable when 7.5 passes for it |

**Rules.** effect: `Effect.retry` with a `Schedule` for start, `Effect.timeout` and `Clock` for the 30-minute cancel, secrets as `Redacted` and never logged. code-standards: credential, runner, run ports and reply are separate modules, and harness capabilities are data the test reads, not `if` branches per harness.

**Tests.** The fake harness drives an ambiguous start timeout, a watcher whose lease expires mid-run (another resumes from the stored cursor) and a cancel at timeout. Budget races run 10 concurrent fires against a cap of 3. A reply retried after a timeout posts once. A revoked credential is refused. A real Codex run on staging replies on a test GitHub PR and in a test Slack thread, and drafts where attribution can't be proven.

**Exit gate.** All pass, and the real-Codex receipts (run id, session id, comment URLs) are recorded in the PR.

**Migration and rollback.** `runs` and its lease, cursor and request-id columns are additive. Agent actions have their own `Config` switch, so a bad runner is stopped without a deploy, and pending runs are cancelled through the harness. Credentials expire on their own. Run events stay in the ledger as history.

**Charlie.** Put the org's OpenAI key for Codex into the ledger's staging org. Link a test GitHub and Slack account.

## Phase 8: ledger web app

| PR | Owns | Contents |
|---|---|---|
| 8a | `apps/ledger-web` skeleton | Vercel project, auth proxy to the ledger API, theme, `packages/ui` frames |
| 8.1 | Log board | Live log (replay after `seq`, then `LISTEN`), filters, snapshot paging |
| 8.2 | Chain and Person boards | Refs show their `basis` labels |
| 8.3 | Triggers and Trigger boards | Composer through TanStack Form, agent and webhook actions, run history and drafts |
| 8.4 | Sources and Webhook source boards | Create a source, show and rotate secrets, recent deliveries and conflicts |
| 8.5 | Settings | Keys, the Slack writer switch, People suggestions, budgets |

Paper is the source of truth for the seven boards. The undrawn states (the Add-source menu, the Chains and People lists, and chain-on-row) wait for Charlie's boards, or are built from existing components and listed as gaps in the spec.

**Tests.** Playwright specs per board in the hermetic tier, light and dark screenshots of each board next to its Paper board, keyboard and empty, loading and error states, and the layout-shift check.

**Rules.** charlie, per board: the live log is a TanStack Query stream with no `useEffect` fetching, trigger and source forms use TanStack Form, filters use shared dropdowns and never `<select>`, no nested ternaries for row states, and `cn` for classes. code-standards: one component per file under 150 lines, and board logic in a typed hook.

**Exit gate.** Each board matches Paper in its screenshots, and its specs pass.

**Migration and rollback.** No database change. Each board is a Vercel deployment, rolled back with Vercel's instant rollback or a revert. Until phase 10 the app lives only on its preview and staging domains.

**Charlie's manual steps.** Create the `apps/ledger-web` Vercel project (8a), and draw the undrawn boards in Paper when he chooses.

## Phase 9: ledger deploy, observability and load test

| PR | Owns | Contents |
|---|---|---|
| 9.1 | `infra/ledger/bootstrap.sh`, `infra/ledger/deploy.sh`, `.github/workflows/deploy-ledger.yml` | Creates once the App Runner `avazal-ledger` service, the instance role, SQS queue and DLQ, KMS grant, SSM `avazal/ledger/*` and the DB role (DML on `ledger.*` and auth tables only). The deploy migrates `ledger.*` only, then rolls back the service on failure |
| 9.2 | Migration compatibility test | The previous revision's integration suite runs against the new schema before each deploy |
| 9.3 | Telemetry | Spans and log annotations with `deliveryId`, `eventId`, `fireId` and `runId`, redacted. Metrics: backlog age per stage, expired leases, DLQ depth, quota hits, spend per org |
| 9.4 | Alerts and runbooks in `docs/runbooks/ledger-*.md` | Alerts on backlog age over 5 minutes, any DLQ row, spend at 80% of cap, and a 5xx rate above 1%. Runbooks: replay, source deletion, person forgetting, rollback |
| 9.5 | Load test in `scripts/perf` | 100 orgs of synthetic data. Measures the p95 targets in design §4 |

**Rules.** effect: `Config` for every setting, spans named `Service.method`, `Effect.annotateLogs` with ids only. code-standards: bootstrap and deploy are separate scripts, and the deploy never creates resources. AGENTS.md: `deploy-ledger.yml` deploys only and runs no lint, test or e2e.

**Exit gate.** The staging service is healthy on its App Runner default domain, the alerts fire in a drill, and the p95s are met or the design is updated with the measured numbers.

**Migration and rollback.** The deploy migrates `ledger.*` only, and 9.2 proves the previous revision runs on the new schema, so rolling back the service never needs a schema rollback. Migrations are fixed forward. Bootstrap is idempotent, and its resources are deleted by hand only before launch.

**Charlie.** Run `bootstrap.sh` once with admin credentials. Add the `avazal/ledger/*` secrets.

## Phase 10: launch and retirement

| Step | Action | Who | Proof | Rollback |
|---|---|---|---|---|
| 1 | Every launch gate below is green | Agent | Checklist with links | — |
| 2 | Confirm 14 days without workspace traffic on `api.avazal.com` (App Runner request logs by path) | Agent | Logs Insights query result | Wait |
| 3 | Move the `api.avazal.com` custom domain to `avazal-ledger`. Ledger answers old workspace operations with `410` and the new URL | Charlie | Ledger discovery and MCP OAuth on `api.avazal.com`, `healthz/deep` | Re-associate with `avazal-server` (certificate validation takes minutes to hours) |
| 4 | Move `www` and the apex to the ledger Vercel project. Workspace app routes redirect | Charlie | Ledger sign-in on `www`, workspace redirects | Move the domains back |
| 5 | Make Mintlify ledger-only after inventorying inbound links. Needed guides go next to Scalar, old paths redirect | Agent | A link check over the inventory | Restore the guides |
| 6 | After 30 days, remove old callback URLs and the old audience | Charlie, then Agent | Provider dashboards show no traffic | Add them back |

**Rules.** effect: the `410` responses for old workspace operations are a schema-defined error, not ad hoc responses. cloud-e2e: validate on `main` with `healthz/deep` after each domain move.

## Phase 11: Workspace triggers move to the ledger

**Goal.** The Slack app keeps only posting, interactivity, its ledger writer and its ports (design §8). Each Workspace trigger kind becomes a ledger trigger with Slack or GitHub as its source and the agent action replying in Slack, one kind per PR.

| PR | Owns | Contents |
|---|---|---|
| 11.1 to 11.4 | One trigger kind each: message, list item, GitHub, schedule | Copy that kind's saved triggers into `ledger.triggers`, switch it per org, then delete its Workspace path: matching, dispatch, starts, try and ticker, and its `trigger-*` repositories in `packages/ambient` |
| 11.5 | `packages/ambient`, Workspace MCP | Once no kind is left, delete the rest of `ambient`'s trigger code, the Workspace's `packages/triggers` port implementations and its MCP trigger tools |
| 11.6 | `packages/ledger/src/sources/presets/linear.ts` | The Linear preset, as mapping data on the `generic` adapter |

**Tests.** Each kind's Workspace e2e specs are rewritten against the ledger trigger and pass with the Slack fake. A trigger fires on one path only while its kind is switched. `bun run knip` finds no dead Workspace trigger code.

**Exit gate.** The Workspace no longer imports `packages/triggers`, and the boundary test passes.

**Migration and rollback.** The Workspace `trigger` table stays, read-only, until every kind has moved, so a kind rolls back by switching the org back and reverting its delete. Dropping the table is a `data-loss.json` entry.

**Charlie.** Approve the table drop at the end.

## Launch gates

| Finding | Gate | Phase | Test |
|---|---|---|---|
| B1 | Tokens, codes and refresh tokens don't cross issuers, sessions are independent, discovery is exact | 0 | `97-two-issuers` and auth integration tests |
| B2 | Every matrix row has a receipt, rollbacks are rehearsed, no blanket redirect | 1, 10 | Matrix receipts, `96-mcp-oauth` on both hosts, redirect spec |
| B3 | Work survives a kill at every boundary, one fire record, no duplicate replies | 4, 6, 7 | Crash suites, reply-retry test |
| B4 | No cross-org or hidden-intermediate leak | 3 | Policy suite |
| H1 | Slack eligibility, deletion contract, `ledger:` scope shredding | 3, 4 | Slack writer tests, crypto test |
| H2 | Run credential scope, attribution or draft, budget races, origin filter, leased watcher resumes from its cursor | 6, 7 | Runner suite, capability test, real-Codex receipts |
| H3 | No workspace code in the ledger | 2 | Boundary test, Biome fixture, bundle check |
| H4 | Ledger bootstraps and migrates on its own, old revision runs on the new schema | 9 | Compatibility test, staging deploy |
| H5 | Matrix complete with owners | 1 | Receipts in the phase PR |
| H6 | Raw verify, replay, conflicts, quotas, egress | 4, 6 | Scheme vectors, quota and egress tests |
| M1 | Layers wire, schemas are bounded, contracts round-trip | 3, 5 | Typecheck, round-trip suite |
| M2 | Snapshot cursors, index plans, measured p95 | 3, 9 | Paging test, `EXPLAIN`, load test |
| M3 | Frames shared, controllers app-local | 2, 8 | Screenshots in both apps |
| M4 | Alerts and runbooks exist and were drilled | 9 | Alert drill |
| L1 | Ref basis shown, `people:link` enforced, camelCase | 3, 5 | Scope matrix, contract tests |
| L2 | Workspace guides preserved | 10 | Link check |

## Risks

| Risk | Owner | Mitigation |
|---|---|---|
| A Better Auth upgrade changes how the plugin `schema` option maps tables | Agent | Pin the version. `97-two-issuers` runs on every auth upgrade |
| Codex ignores the idempotency key or changes its API | Agent | The capability test blocks selection. Capy becomes the fallback once 7.6 passes |
| A provider console step is missed and connections break | Charlie | Matrix receipts, old URLs kept for 30 days |
| Slack terms or a customer objects to full text | Charlie | The org admin's switch and the deletion contract. Full text is the default once the writer is on. A pointer-only mode would be a new decision, not built for launch |
| Spend runaway from loops or fan-out | Agent | Origin filter, durable reservations, spend alert at 80% |
| Renames break the desktop release or Vercel builds | Agent | 2e is its own PR, with a preview build and a desktop dry run before merge |
| Shared auth tables migrate under the ledger | Agent | Only the workspace deploy owns them, plus the compatibility test |
| Postgres targets missed at scale | Agent | Load test in phase 9, then the partition and dedupe-table route |

## Open decisions for Charlie

| Decision | Recommended default |
|---|---|
| Who `reply` posts as when the owner can't be proven | Save it as a draft for the owner. An Avazal app identity per provider comes later |
| Second harness after Codex | Capy, after 7.6 adds model choice and proves its `requestId` dedupes creates |
| Plan limits: runs per day, spend cap, events per day, retention | 50 runs a day, $50 a month, 50k events a day, 13 months, per org on the first plan |
| The workspace's Mintlify guides | Keep the connect and MCP guides next to Scalar on `api.work.avazal.com`, and redirect the rest |
| Chain on every log row or on hover (undrawn in Paper) | A one-line chain trail on hover and in the row's detail, so the log stays scannable |
| The Add-source menu and the Chains and People list boards | Draw them before phase 8.4. Until then they're built from existing components and listed as gaps |
| Whether the Slack writer starts off or on for a new org. Either way, once it is on it stores full message text, as Charlie decided | Off until an admin turns it on, because it sends every public channel's messages to a new product |
