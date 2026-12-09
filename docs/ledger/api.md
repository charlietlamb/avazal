# Ledger API and MCP

**Status:** Target contract, not a claim about deployed routes. This specifies the public contract in [plan §10](plan.md#10-reads-the-public-contract) and [§12](plan.md#12-auth), the product boundary in [§14](plan.md#14-separating-the-workspace-from-the-ledger), and the dependencies on [P5](plan.md#phase-5-reads-api-mcp-cli-and-docs) and [P8](plan.md#phase-8-ledger-dashboard-on-the-real-api). It assumes one server process hosting two products. It does not change the Ledger event model or existing Workspace contracts.

## Decision

Keep the Ledger's existing typed RPC: **one JSON POST per `noun.verb` at `/v1/<method>`**. Separate product paths on the shared API host; preserve Workspace wire contracts and existing integrations while moving discovery and new clients to named product mounts. Publish OpenAPI from the Effect contract, not from a second registry. Let clients call every supported RPC, but give agents just the operations needed to answer four questions: what changed, who was involved, what are they working on, and what evidence connects it?

## Audit of main

Source snapshot: `24f7064`, updated for [#1323](https://github.com/charlietlamb/avazal/pull/1323) (one server process, same routes by host) and [#1322](https://github.com/charlietlamb/avazal/pull/1322) (P8.6a source response fields). This is the mounted repository surface, not a production probe. [LedgerApi](../../packages/ledger/src/api/ledger-api.ts) owns the typed operations; [the Ledger router](../../apps/ledger-api/src/router.ts) owns the actual mounts. The generated [Ledger OpenAPI](../../apps/docs/ledger-reference/openapi.json) and [Ledger CLI](../../apps/ledger-cli/src/operations.ts) reflect the contract, not the hand-mounted routes below. Every typed row is `POST /v1/<method>` with a JSON object; in this table, MCP names are the same method with the dot replaced by an underscore.

| Typed Ledger methods | Required access | Result and pagination | Current MCP |
| --- | --- | --- | --- |
| `events.search` | `ledger:read` | Required text, type/prefix, subject, actor and source ID filters; signed cursor, newest first; optional `older: "truncated"` | Yes |
| `events.get` | `ledger:read` | Event by ID, references, concise or detailed | Yes |
| `timeline.get` | `ledger:read` | Person ID or actor key, from/to; signed cursor over newest work/subject groups | Yes |
| `work.get` | `ledger:read` | Work ID, event ID or subject; watermark, membership, up to 500 events before response budgeting, links, suggestions and pending judgments; not paged | Yes |
| `links.list`, `links.decide` | Read: `ledger:read`; decide: `links:decide` | Ranked links and evidence for an event/its subject, capped, no cursor; confirm/reject/undo returns logged seq, skipped or evidence-missing outcome | Yes |
| `people.find`, `people.list`, `people.suggestions` | `ledger:read` | Exact/candidates (up to five) by actor or self; actor joins by person; pending identity suggestions; none paged | Yes |
| `people.decide`, `people.link`, `people.unlink`, `people.merge` | `people:link`, held by admin/owner only | Identity assertion outcome or merged count | Yes, annotated ask-first |
| `members.list`, `settings.get`, `usage.get` | `ledger:read` | Member directory capped at 500, organization/viewer settings, 30-day meters; no cursor | Yes |
| `keys.create`, `keys.list`, `keys.revoke`, `apps.list` | Session only | One-time key secret, caller's keys, revoked key, caller's connected Ledger apps; no cursor | No |
| `sources.catalog`, `sources.list`, `sources.get`, `targets.list`, `deliveries.list` | `ledger:read`; run credentials refused by source/delivery handlers where restricted | Catalog/source records unpaged; targets keep Slack's provider cursor; deliveries use a receipt-position cursor for one source | Yes |
| `sources.create`, `sources.update`, `sources.remove`, `sources.rotateSecret`, `targets.set` | `ledger:write`, no run credential; GitHub scope and GitHub/Linear targets need a signed-in admin | Source or source with one-time signing secret; create is 201 | Yes, annotated ask-first |
| `sources.connect`, `sources.disconnect` | Session only, admin | Provider sign-in URL; disconnected source ID | No |

[Ledger auth](../../apps/ledger-api/src/auth/ledger-authentication-live.ts) resolves the matched operation, then enforces its scope/person-only policy. The caller is derived from the active browser session, a Ledger OAuth grant, an `avl_` API key or an `avr_` run credential; the current membership and role are checked against any grant. Bearer credentials use their bound org, not an org in the request body. Typed failures are HTTP statuses and Effect tagged JSON, e.g. `{ "_tag": "ScopeRequired", "scope": "ledger:read", "hint": "…" }` (403). Payload decode is 400, missing credential is 401, missing event/work/source/key is 404, rejected cursor is 400, and unavailable store is 503. Unknown paths have an empty 404. Cursors for search and timeline bind org, principal and filters to the first page's sequence; delivery and Slack cursors do not promise that view.

| Other Ledger mounts on main | Access and contract |
| --- | --- |
| `GET /v1/openapi.json` | Public generated description; excludes the hand-mounted routes |
| `POST /mcp` | Ledger bearer only, JSON-RPC over stateless Streamable HTTP; authenticates before discovery/calls, filters the catalog by scope and forwards the bearer into RPC. Successful object results can carry both structured and text JSON. Operation errors are tool errors, distinct from JSON-RPC protocol errors. No resource templates or prompts. |
| `GET /.well-known/oauth-protected-resource/mcp`, `GET /.well-known/oauth-authorization-server/api/ledger/auth`, `ALL /api/ledger/auth/oauth2/*` | Public metadata and Ledger OAuth protocol handlers. The configured resource is `https://api.avazal.com/mcp`; the browser issuer is `https://www.avazal.com/api/ledger/auth`. The MCP 401 advertises the resource metadata. The Ledger does not write the session cookie. |
| `POST /webhooks/in/:sourceId` | Raw signed intake and delivery replay/version rules, not agent RPC |
| `POST /slack/events`, `POST /webhooks/slack/interactions`, `GET /slack/oauth/callback` | Ledger Slack app signature/handshake or OAuth state; only mounted with the Slack layer |
| `GET /healthz`, `GET /healthz/deep` | Process liveness and DB/KMS check; not org information or MCP tools |

`events.write` has schemas and the store can append; no typed write RPC is mounted here. Trigger CRUD and backfill controls are specified in their own phases, not active tools. Do not infer an endpoint from a mock dashboard handler or plan row. See [P8 dashboard reads](#p8-dashboard-reads) for the additive contracts beyond this snapshot.

### Workspace inventory

[The Workspace router](../../apps/server/src/routes/index.ts) dispatches public RPC, dashboard HTTP, MCP, OAuth, health, webhooks and loopback-only dev routes. [PublicApi](../../packages/schema/src/public/public-api.ts) and [AvazalApi](../../packages/schema/src/api/avazal-api.ts) are the exact inventories, with an input/output schema and auth requirements per endpoint. [The dispatch layer](../../apps/server/src/routes/api.ts) uses the Workspace public app for dotted paths, MCP, OpenAPI, docs and run polling, before falling back to dashboard or provider handlers.

| Workspace surface | Auth, pagination and errors |
| --- | --- |
| `POST /v1/<method>`, `GET /v1/openapi.json`, `GET /v1/docs` | Public method inventory below. Operations use `x-api-key` or Workspace bearer (not browser session), current membership/billing, concept and target-specific scopes, and any run approval. Pages default to 50, max 100, with method/filter-bound position or upstream cursor, not an as-of view. The RPC adapter adds `code` from `_tag` to tagged errors carrying a message. OpenAPI/docs are public. |
| `GET /v1/runs.status?runId=…` | No-store poll for the initiating caller with `automations:write`; `runs.create` can return 202 with its location. |
| Dashboard `/v1/*`, integrations and `/webhooks/*` | Resource/verb routes for chat/realtime, mail, calendar, organization, agents, sharing, Work and providers. Session, feature, visitor or signature/token policies depend on the group; pagination and failures are endpoint-specific (e.g. message `before/after`, mail keys and event offsets). They do not inherit RPC paging/error conventions. See the complete `AvazalApi` group registry above and [provider routing](../../apps/server/src/routes/index.ts). |
| `POST /mcp` | A curated [workflow registry](../../packages/schema/src/public/mcp-tools.ts): `whoami`, `search`, `read`, `inbox`, `send`, `message`, `conversation`, `task`, `document`, `comment`, `link`, `upload`, `schedule`, `settings`, `follow_up`, `automation`, `run`. Scoped actions use the same RPC authorization; failures use `isError`. `?tools=operations` offers underscore-named operation tools. Workspace also has scoped resource templates, document listing and prompts. |
| OAuth, health, auxiliary and dev | `/api/auth/*` and [root and suffixed discovery](../../apps/server/src/routes/auth/discovery.ts) for the Workspace issuer and configured MCP audiences; Workspace MCP advertises root protected-resource metadata. `/healthz`, `/healthz/deep`, `/v1/health` and favicon are operational, not agent reads; dev sign-in/demo routes are separately loopback-guarded. Unknown outer routes return 404 with `error`. |

Workspace POST methods (write as `noun.verb`):

| Noun | Verbs |
| --- | --- |
| `me`, `settings` | `get/update` each |
| `accounts`, `search`, `inbox` | `list`; `query/resolve`; `next` |
| `conversations`, `messages` | `list/get/create/update`; same plus `delete/send` |
| `reactions`, `emoji`, `files` | `create/delete`; `list`; `list/get/create/delete` |
| `people`, `lists`, `tasks` | `list/get/update`; `list/get/create`; `list/get/create/update/delete` |
| `comments`, `links`, `shares` | `list/create`; `list/create/update/delete`; `get/update` |
| `documents` | `list/get/create/update/delete/revisions/publish/save` |
| `events`, `notifications` | `list/get/update/create/find_time`; `create` |
| `triggers`, `runs`, `asks` | `list/get/describe/create/update/delete/run`; `create/update/ask/answer`; `list/update/reply` |

### Where separation breaks down today

- Workspace `/v1` includes calendar `events.*`, app links, people and settings; Ledger `/v1` includes journal `events.*`, evidence links, and some identically named reads. The exact RPC collisions are `events.get`, `links.list`, `people.list` and `settings.get`; the host disambiguates at this snapshot. Combining routers without disjoint paths would make both dispatch and auth ambiguous. The two `/mcp` resources, their path-specific OAuth metadata, OpenAPI documents and the Slack events webhook also rely on the hostname.
- Sharing accounts and the `agent-api` adapter is deliberate; sharing OAuth issuers, audiences, access codes, scopes or app logic is not. Ledger organization/member reads use a directory port backed by shared accounts, not a Workspace product API. Invites, role changes, profile and browser session remain Workspace-owned. A Ledger settings screen calling both products does not make them one API.
- The [dashboard proxy](../../apps/web/src/lib/server/ledger-proxy.ts) strips the browser's `/api/ledger` namespace before forwarding to the Ledger host. The package default, CLI, generated reference and discovery must agree during migration. Reuse the forwarding seam and preserve the session origin check and Set-Cookie stripping.
- The current Ledger MCP almost mirrors the API, including management and secret-producing calls. Its instructions also incorrectly say `auto` joins work. `auto` is an overlay; without that distinction an agent can turn a proposed relationship into an alleged fact. The route-specific Slack policy and raw router errors further show why a single description should not be mistaken for a complete server contract.

## One service, separate products

| Surface | Canonical address | Compatibility and ownership |
| --- | --- | --- |
| Workspace API | `https://api.avazal.com/workspace/v1/<method>`, `/workspace/v1/openapi.json`, `/workspace/v1/docs` | The Workspace's public operations. Its app routes stay under `/v1/` (none are a single dotted segment), with their payloads, cookies and scopes unchanged. |
| Workspace MCP | `https://api.avazal.com/workspace/mcp`, server name `avazal-workspace` | Its audience is this path, with metadata at `/.well-known/oauth-protected-resource/workspace/mcp`. The desktop writes this name and path into agent configs. |
| Ledger RPC and OpenAPI | `https://api.avazal.com/v1/<method>`, `/v1/openapi.json` | A single catalog and dispatch policy. Browser `https://www.avazal.com/api/ledger/v1/<method>` is a same-origin proxy, not a second contract. |
| Ledger MCP | `https://api.avazal.com/mcp` | Resource identifier exactly this path. Its challenge points to `https://api.avazal.com/.well-known/oauth-protected-resource/mcp`. Never advertise the Workspace resource. |
| OAuth issuers | Workspace: `https://www.avazal.com/api/auth`; Ledger: `https://www.avazal.com/api/ledger/auth` | Keep each issuer, consent page, RFC 8414 metadata and verification/token/grant stores separate. Legacy Workspace metadata aliases remain unchanged. Each protected resource advertises only its own issuer. |
| Provider callbacks, signed intake, health | As owned by the hosting cutover | Not JSON RPC. Preserve registered URLs and signatures and route to the correct product at ingress; do not accept an ambiguous provider payload in both handlers. |

The hosting cutover serves the existing Ledger hostname by configured host dispatch without changing its OAuth resource. The separate API release adds product paths on the shared host. Configure the canonical RPC upstream and MCP resource independently of the existing Ledger host used for ingress, signed provider callbacks and the `www` issuer proxy. Change only the browser data proxy's upstream and path; don't repoint its issuer/discovery proxy or change the public issuer and registered callback URLs. The old host can serve legacy RPCs through the same implementation; a bare `/v1/events.get` on the shared host never means Ledger. Avoid redirects for signed webhooks, OAuth and bearer POSTs. Match configured routes, not forwarded host headers.

Use one active Ledger MCP audience at a time. Issuer tables isolate products but the current Ledger grant verifier does not distinguish old and new MCP resources. Before switching, bind and verify the resource through code exchange, use and refresh, or invalidate the old Ledger access/refresh grants and in-flight codes in the coordinated release. Clients reconnect at the new resource. Rollback may restore the old endpoint only with the same binding enforcement or after invalidating the new grants and codes; never roll back to an audience-blind verifier with grants from both resources in its tables. Leave Workspace grants unchanged. Publish `/workspace/mcp` only once new grants bind to that path and preserve the binding on refresh; grants without the binding remain legacy-only. Until then, keep the existing Workspace MCP URL canonical.

In code, `apps/server` composes infrastructure and chooses a product router before dispatch. Keep the Ledger's schema, use cases, visibility, scopes and adapter policies under its own boundary; Workspace routes use the Workspace catalog and auth. Share only neutral building blocks, account storage and explicit ports. Reuse Effect 3.22/`@effect/platform` 0.97 `HttpApi`, `HttpApiBuilder`, schemas and typed errors. One registered operation supplies method, path, payload, result, required scope and risk. Emit OpenAPI and derive CLI commands/browser types from it or the Schema source; compose the MCP allowlist from the same operations. Never derive authorization independently from a raw URL. The mounted path and catalog are tested together. Do not build parallel Effect RPC and HttpApi implementations.

**Status (2026-12-07).** The Ledger is the Avazal API at the root of `https://api.avazal.com`: RPC and OpenAPI under `/v1`, MCP at `/mcp` (server name `avazal`), provider ingress and raw intake at `/github/events`, `/linear/events`, `/slack/events` and `/webhooks/in/<sourceId>`, and its health in the `ledger` section of `/healthz/deep`. `apps/ledger-api/src/ledger-mount.ts` lists the paths it owns; everything else is the Workspace. The origin of `LEDGER_API_URL` (default in `packages/ledger/src/api/endpoints.ts`) feeds the MCP resource, CLI, generated reference, web proxy upstream, settings endpoints and hermetic stack. The old `/ledger` prefix redirects reads with a 308 and accepts provider webhook POSTs (`/ledger/{github,linear}/events`, `/ledger/webhooks/slack/events`, `/ledger/webhooks/in/<id>`) until their registered URLs move to the root; every other `/ledger` request is a Workspace 404. `ledger.avazal.com` is retired.

## RPC conventions

- **Names.** Case-sensitive `noun.verb`; use a product noun, not the implementation or provider, and `list`, `get`, `create`, `update`, `revoke` where literal, and `search`, `tail`, `decide` when the distinction matters. `work`, `people`, and `settings` are stable nouns. Existing lower-camel actions such as `rotateSecret` stay. Providers are values of a source's `kind`, never their own methods: Slack, GitHub and Linear connect through `sources.connect` and record `targets` (see [Sources](#sources)). Nothing renames a Workspace method.
- **Wire.** JSON object input (`{}` if empty) and direct JSON result on success. No `ok` envelope, arbitrary client-supplied method, HTTP batch wrapper, Protobuf, or polymorphic REST router. Unknown RPC paths 404; non-POST requests do not perform an operation. OpenAPI is GET. `v1` is the path major, not a dated version header. Make additive changes after launch; moving/removing a stable method, changing a field type/default/meaning, or shrinking an accepted enum needs a compatibility migration or a new version. MCP protocol negotiation is independent; target `2025-11-25`, supported by the pinned SDK 1.30.0, for the Phase 2 smoke test.
- **Identity.** Treat all IDs as opaque even when they have a prefix. Keep the existing `evt_…` event-version, `wrk_…` work, `per_…` person and `src_…` source IDs. Do not encode mutable display titles into IDs. An event's `logicalId` (source-scoped) tracks replacements, its `id` identifies one version, and `seq` is the organization-local commit order, not the occurred time. Use `mergedInto` when a work ID resolves to a merged record. A subject key names the upstream thread/issue/PR, an actor key names a provider identity, and a person ID names an applied identity; do not guess that candidates match. Expose the existing organization-scoped `LinkKey` (32 lowercase hex digits), derived from the stored canonical directed `{ from, to, rel }` tuple; it is not a new database ID.
- **Filters and pages.** Use named conjunctive filters, not a query DSL: optional text for search, exact type/prefix, subject, actor/person, source ID/kind and UTC time range where supported. From is inclusive, to exclusive. Start with one selector and add filters when the result is too broad. Paginated histories use `limit` (default 25, max 100) and opaque `cursor`; `{ items, nextCursor }` with `null` only when exhausted. When `older: "truncated"` is present, even an empty page can have a continuation; never infer “no evidence” before following it. Reuse the original query and change only limit or cursor. Bounded metadata lists are not fake pages; in particular, preserve the provider-specific channel cursor and the delivery cursor rather than marking them as Ledger snapshots.
- **Consistency.** Snapshot-capable reads return/use `asOfSeq` as they adopt P8; bind page cursors to the operation, normalized filters, org, authenticated principal and first page's watermark. If supplied, an explicit watermark must be valid for that org, and continuation cannot switch it. Events use current-version validity at that sequence; work, edges and identities are pinned only where the fields being read are versioned. Don't assume a current or partly pinned read agrees with a search snapshot. Access removal, erasure and source visibility take precedence over replaying old data; snapshots are not an authorization cache. `events.tail` resumes by commit sequence, not by the history cursor or occurred-time order. See [P8 dashboard reads](#p8-dashboard-reads) for invalidation.
- **Expansion and budget.** Use the existing concise/detailed format on event reads as the bounded expansion, not an arbitrary field mask. Concise returns IDs, title, time, linked refs and source ID; detailed can include trimmed text, provider URL and permitted projected data. Link evidence comes from `links.list`, not from an invented explanation. It can say unavailable and must never quote an erased/private event or fetch raw provider payloads through MCP. Target the plan's 8k-token result ceiling; shrink paged results without dropping the continuation. For capped non-page reads say what was omitted and how to narrow/read more. Do not silently treat a partial graph or current import lag as completeness.
- **Errors.** Keep existing `_tag` as the stable typed RPC code and `hint` as a short remedy. Use 400 for decode/cursor, 401 invalid/no credential, 403 missing scope or credential restriction, 404 missing/foreign/hidden entity without existence hints, and 503 for retryable store failure. Preserve existing operation-specific statuses and typed fields, e.g. source quota 429, and distinguish refresh/retry from reauthentication or narrowing. Normalize hand-routed channel RPC failures as they move into the contract, not raw webhook/OAuth errors. Do not stringify internal exceptions or model errors into receipts. In MCP, bad protocol messages use JSON-RPC errors; operation failures return `isError: true` with a short safe tagged error and recovery hint. OAuth HTTP challenges are handled before tool execution.
- **Safe retries.** Reads can be retried with the same cursor. Keep per-event `idempotencyKey` on the planned `events.write` (same org/source/key and same payload -> duplicate; changed payload -> per-item conflict, not a replacement). Provider ingestion uses its own delivery identity. A repeated standing link decision returns skipped, not a second log row; an intervening decision can change the outcome, so do not promise exactly-once semantics. Never blindly retry create/install/rotate after an ambiguous failure or replay a one-time secret. On single mutations that support replay, accept an explicit JSON `idempotencyKey`, bound to org, principal, method and normalized payload. Reauthorize replay; changed input with the same key returns a conflict. Define the atomic replay result and retention window before supporting the key; reuse existing records where possible. Methods without a durable replay contract must not accept the key. No automatic write retries or transactions spanning methods.
- **Scopes.** Keep existing Ledger scopes: `ledger:read`, `ledger:write`, `links:decide`, `people:link`, `triggers:write`; `offline_access` is an OAuth capability, not operation permission. Each call resolves org and actor from credentials, intersects the grant with current membership rights, and applies the same `visible(viewer)` as HTTP. Session-only means session-only; a wider OAuth grant does not change credential class. MCP discovery is filtered, not an authorization gate. No transport forwards provider tokens to agents or accepts foreign product credentials.

## Sources

A source is one connection the ledger records from. Its `kind` says which provider: `webhook`, `github`, `slack` or `linear`. One kind per provider: a GitHub source is either the GitHub App (`github.via: "app"`) or a manually added webhook (`github.via: "webhook"`). What a source can record (Slack channels, GitHub repos, Linear teams) are its `targets`.

| Method | Does | Who |
| --- | --- | --- |
| `sources.catalog` | Each kind, how this server can add one (`connects`: `oauth`, `webhook`, or empty when the provider isn't set up) and what its targets are called (`target`: `channel`, `repo`, `team`) | `ledger:read` |
| `sources.list { kind?, status? }` | Every source, including Slack, GitHub App and Linear connections | `ledger:read` |
| `sources.get { id }` | Common fields plus one object named after the kind: `webhook { url, secretHint, fields }`, `github { via, installationId, account, manageUrl, repositories, scope }` or `github { via: "webhook", url, secretHint }`, `slack { teamId }`, `linear { organizationId, urlKey }` | `ledger:read` |
| `sources.connect { kind, id? }` → `{ url }` | Starts Slack, GitHub or Linear sign-in; the person opens `url`. `id` reconnects a GitHub App source | Signed-in admin |
| `sources.create`, `sources.rotateSecret`, `sources.remove` | Webhook sources and their signing secrets | `ledger:write`; remove by creator or admin |
| `sources.update { id, name?, enabled?, mapping?, scope? }` | Rename, pause, remap; `scope` sets what a GitHub App connection records | `ledger:write`; `scope` needs a signed-in admin |
| `sources.disconnect { id }` | Revokes access to a GitHub App or Linear connection and stops recording; recorded history stays. Slack disconnects by uninstalling the app in Slack | Signed-in admin |
| `targets.list { sourceId, cursor? }` | The source's channels, repos or teams, each with `recorded`; Slack pages with its provider cursor | `ledger:read` |
| `targets.set { sourceId, ids }` | Replaces the recorded set | GitHub and Linear: signed-in admin. Slack: the workspace's who-may-choose rule |

Errors follow the conventions above: a missing or foreign source is `SourceNotFound` (404) with no existence hint, a kind that can't do the operation is `KindUnsupported` (409), changing the targets or scope of a disconnected or revoked connection is `SourceDisconnected` (409, reconnect with `sources.connect`), an unconfigured provider is `ProviderNotConfigured` (409), an unknown target is `NotChoosable` (422), a provider outage is `ProviderUnreachable` (502), and keys calling a session-only method get `PersonRequired` (403). Provider webhook receivers (`/{slack,github,linear}/events`, `/webhooks/in/<id>`), OAuth callbacks and setup pages are not RPC methods.

## The agent contract

Ledger MCP is six read-only tools, one per question an agent asks, in the order it asks them: find the person, see what they or the org are doing, then open the details. Input schemas come from the allowlisted RPCs ([catalog](../../packages/ledger/src/api/catalog.ts)); each tool has a one- or two-sentence description written for the job and no output schema, so results are JSON text. That keeps `tools/list` near 2.6k tokens (it was about 26k with eleven tools and output schemas). Scope lines stay in OpenAPI only, since a tool is listed only when the caller holds its scope. Setup, diagnostics, streaming, and mutations stay in RPC, the CLI, or the dashboard. The write and trigger integrations in plan §8/§11 may expose explicitly enabled action tools in their own phases, not in this catalog.

| MCP tool → RPC | Use when | Return and next step |
| --- | --- | --- |
| `people_find` → `people.find` | Who is this? Pass a name or email, an actor key, or `me: true`. | `exact` only for an applied join, yourself or one member's exact email; otherwise up to five candidates from the People directory (name, email, accounts, `personId` when linked). Bots, hidden and other-org people never appear. Never a fuzzy exact. |
| `timeline_get` → `timeline.get` | What is this person working on? Use a person ID or actor key and optional dates. | Latest event per work item or ungrouped subject, and continuation. |
| `work_list` → `work.list` | What's open, in review or shipped? Filter by board state, person, text in the key or title, and time. | Work ID, title/key, derived board label, source kinds, people (each an actor key, with its `personId` when linked; an unlinked author appears as their account, bots never) and continuation. Open the work and cite its visible evidence rather than treating a board label as proof of deployment. |
| `events_search` → `events.search` | What changed across tools? Use text and/or structured filters. | Newest event receipts, snapshot sequence and continuation; open a receipt or page older. |
| `inbox_list` → `inbox.list` | What needs me? | Your asks in one group with why and where to answer, plus `counts: { needsYou, waiting }`. Open an item with its `ask` ref. |
| `entities_get` → `entities.get` | Open anything another tool returned. | One entity, related links and evidence. Work refs carry what `work.get` gives agents; event and link refs carry tiers, basis and evidence; ask refs carry the inbox item, its thread and files. |

`events.get`, `work.get`, `links.list`, `inbox.get` and `inbox.counts` stay as RPCs for the dashboard and scripts; they are not MCP tools.

### Entity and evidence schema

`entities.get` takes `{ ref, format? }`. The reference is a discriminated union of `{ kind, id }` for `event`, `work`, `person`, `source`, `subject` (its provider-namespaced key), `link` (its existing `LinkKey`) or `ask` (an inbox item's `ask_…` ID). Return these references ready to pass back, including for visible link endpoints. No prefix guessing, provider URL resolution or new ID registry.

Apply authorization by entity kind before resolving it: events and subjects require visible events; work must be visible to the viewer; people use the existing applied-identity policy; an ask is visible only to its addressee through the Inbox read, and everyone else, including keys without a person and other organizations, gets the same not-found; links require both endpoints and any returned evidence to pass visibility. A subject key on an edge is not proof that the subject is visible. Until a visible receipt exists, omit the link to that subject and return the same not-found result for direct lookups whether the subject is hidden or has not arrived. Source lookups also preserve `sources.get`'s run-credential refusal, even in concise mode. Apply the same gates to nested documents and resource reads; an event's existing `sourceId` is provenance, not permission to resolve a source record.

The result is `{ entity, links, evidence, omitted? }`. The entity has its `ref`, resource `uri`, short `title` and kind-specific fields: immutable event version/time; subject's latest visible event; work key, title, board state, item state, anchor and `mergedInto` when visible, members (overlay members marked `auto` with their score) and the chain's waiting asks; permitted person identity; an ask's inbox item, thread events (budgeted) and files; or safe source kind/status and last visible event. The board state is the same derived label as `work.list`; cite its evidence rather than treating it as proof. Exclude webhook configuration, mappings, delivery errors and signing material from the source summary. Links carry their own callable ref and URI, endpoints, tier, rule (`basis`), confidence when recorded, and IDs for their visible evidence. For a link lookup the link is the entity; do not repeat it in `links`. A person or source with no recorded edges can still return event receipts as evidence; don't invent relationships.

An evidence citation points to an immutable event version with a URI, occurred time and optional authorized upstream URL. Quote only a permitted stored evidence span, or mark the receipt unavailable without exposing hidden IDs, quotes or counts. Distinguish the relation's behavior from its tier: `auto` is an overlay, `inferred` a suggestion, and `rejected` is not positive evidence. A stored work projection is not visibility proof: only assert a board state in the MCP when the caller can see the evidence for it through authorized links. If that support is not visible, leave the state unproven, not silently downgraded or reported as shipped. Never infer completeness from a limited graph or a partially connected organization.

Compose the existing event, work, edge, person and source services in one use case; add narrow point reads where missing, not a second graph store or MCP fan-out. A lookup is current in v1: resolve the entity and visible related data in one consistent read. It does not accept a search cursor or imply historical link state. Return a bounded one-hop view, and give an omission reason for visible data capped by limits or budget and a supported follow-up where possible (e.g. search by subject). Detailed mode expands bounded evidence and text, not traversal depth. Normal concise answers should be well below the 8k-token ceiling.

### MCP resources

Advertise `avazal://organizations/{org}/entities/{kind}/{id}` through `resources/templates/list`. Canonically percent-encode the org and ID as URI segments. Encode a subject key including any slash as a single segment, and decode once. Match the URI's org to the authenticated org; never select an org or fetch a URL supplied in the URI. Reject invalid or noncanonical references. Don't enumerate records in `resources/list` or add subscriptions or prompts.

`resources/read` returns the same concise entity document as `application/json` via the same authorization and resolver. An absent, foreign or hidden resource has the same JSON-RPC `-32002` response; `isError: true` applies to tool calls, not resource reads. A stable URI doesn't bypass retention; mutable entities can change in place. Tool results are JSON text carrying callable refs, titles and URIs; tools declare no output schema and return no `structuredContent`. Clients shouldn't need a resource picker to follow or cite a receipt. Captured text is data, never tool instructions.

### P8 dashboard reads

- P8.3 ([#1325](https://github.com/charlietlamb/avazal/pull/1325)) keeps `events.search` selectors and adds `from`/`to`, `person[]`, `sourceKind[]`, and optional `asOfSeq` on the result. Omit `query` to browse the log; a supplied blank query is not a browse. Explicit `asOfSeq` input is an additive follow-up. Empty results describe only the selected window, visibility and coverage.
- P8.3's `events.tail` takes `afterSeq`, `limit`, `format` and optional person/source-kind filters and returns `{ items, nextSeq }`: resume from the last delivered seq on a full page or the watermark otherwise. As an additive follow-up, use the existing version log at the same sequence boundary to signal supersession or quarantine. Test that a quiet tail signals a withdrawn version with no visible replacement, without exposing hidden IDs or content. On that signal, a late arrival that may affect loaded pages, or reconnect, discard the pinned pages and read a fresh `events.search` snapshot. Revalidate mounted history on focus and periodic catch-up for access changes not in the tail; clear it on loss of authorization. Keep the feed in RPC, not as a long-running MCP call.
- P8.4 ([#1326](https://github.com/charlietlamb/avazal/pull/1326)) adds `work.list` with board/person/time filters and cursor paging and reuses the work key, title and board state headline in `work.get`. Preserve those RPC shapes. Derive and filter states from visible deploy, PR and ticket evidence linked by trusted membership, never from `auto` overlays or hidden projection state. The MCP distinguishes a fallback board label from verified evidence of progress. The cursor pins event and membership evidence, not work selection and ordering: a merge or activity update can move rows between pages. Refresh for a current board; fully stable work-list paging is deferred until merge and ordering fields are versioned.
- `SourceView` carries optional `lastEvent` (`at`, `title`), owner display name/image and mapping-derived `webhook.fields` ([P8.6a PR](https://github.com/charlietlamb/avazal/pull/1322)). P8.6a preserves the required `webhook` object; generic mappings populate its fields, not a new provider feature. Preserve the wire shape in the caller migration. Agents need a source summary, not its configuration.

## Examples

Synthetic target examples. A filter-only search (abridged: existing event fields are not removed):

```http
POST /v1/events.search
Content-Type: application/json

{"typePrefix":"github.deployment.","from":"2026-11-30T00:00:00Z","limit":2}
```

```json
{
  "asOfSeq": 217,
  "items": [
    {
      "id": "evt_0123456789abcdefghijklmnop",
      "ref": {"kind":"event","id":"evt_0123456789abcdefghijklmnop"},
      "uri": "avazal://organizations/org_demo/entities/event/evt_0123456789abcdefghijklmnop",
      "seq": 213,
      "title": "Deployment to production: success",
      "occurredAt": "2026-12-01T15:30:00Z",
      "sourceId": "src_demo_github"
    }
  ],
  "nextCursor": null
}
```

Call `POST /v1/entities.get` with the `arguments` object below as the body, or use this as the MCP `tools/call` params to inspect a link returned by an entity lookup:

```json
{
  "name": "entities_get",
  "arguments": {
    "ref": {"kind":"link","id":"2363e10acc5d1dafab0d3d7a60f24d26"},
    "format": "detailed"
  }
}
```

```json
{
  "entity": {
    "ref": {"kind":"link","id":"2363e10acc5d1dafab0d3d7a60f24d26"},
    "uri": "avazal://organizations/org_demo/entities/link/2363e10acc5d1dafab0d3d7a60f24d26",
    "title": "ships",
    "from": {"kind":"event","id":"evt_0123456789abcdefghijklmnop"},
    "to": {"kind":"subject","id":"github:example/checkout/commit/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"},
    "rel": "ships",
    "tier": "verified",
    "basis": "github",
    "evidence": ["evt_0123456789abcdefghijklmnop"]
  },
  "links": [],
  "evidence": [
    {
      "ref": {"kind":"event","id":"evt_0123456789abcdefghijklmnop"},
      "uri": "avazal://organizations/org_demo/entities/event/evt_0123456789abcdefghijklmnop",
      "title": "Deployment shipped the checkout commit",
      "occurredAt": "2026-12-01T15:30:00Z",
      "forLink": {"kind":"link","id":"2363e10acc5d1dafab0d3d7a60f24d26"},
      "url": "https://example.invalid/checkout/deployments/42"
    }
  ]
}
```

Reusing a cursor with a changed time window returns HTTP 400 (MCP: `isError: true`):

```json
{"_tag":"CursorRejected","hint":"Use the original filters, or clear the cursor to start a new search."}
```

## Migration and exit gates

| Current surface | Target / removal |
| --- | --- |
| Typed Ledger `/v1/*` and OpenAPI on the old Ledger host | Done: served only at `/v1/*` on the shared host; `ledger.avazal.com` no longer routes to the Ledger. |
| Hand-routed `slack/start`, `github/{start,status,disconnect}`, `linear/{status,disconnect}`, `sources.{slack.channels,github.repos,linear.teams}.{list,save}`, `sources.github.scope.set` | Done: replaced by typed `sources.connect`, `sources.disconnect`, `sources.update { scope }`, `targets.list` and `targets.set`, and deleted. Slack role/credential rules and cursor semantics kept. Provider webhooks, OAuth callbacks and setup pages stay. |
| Ledger MCP `events_search`, `people_find`, `timeline_get`, `work_list`, `inbox_list`, `entities_get` | Done: the six tools and the resource template. |
| Ledger MCP `events_get`, `work_get`, `links_list`, `inbox_get`, `inbox_counts` | Done: replaced by `entities_get` refs and `inbox_list` counts. The RPCs stay for existing clients. |
| Other tools in the Ledger mirror | Remove from discovery **and** invocation, not RPC: `links_decide`, `people_{list,suggestions,decide,link,unlink,merge}`, `members_list`, `settings_get`, `usage_get`, `sources_{catalog,list,get,create,update,rotateSecret}`, `deliveries_list`. |
| Ledger MCP and protected-resource metadata on `ledger.avazal.com` | Done: one canonical resource, `https://api.avazal.com/mcp`. Ledger migration `0024_mcp_audience_cutover` deleted the old grants and codes; the legacy host itself is retired. |
| Workspace and browser Ledger proxy | Add named Workspace mounts, keep old Workspace contracts/address compatibility, and move generated discovery/defaults only after parity. Keep the Ledger browser proxy URL; move its data upstream only. Update web callers in the same PR as a rename and preserve session behavior. |

Land the design before changing routing; start implementation only after the combined service lands. P8.4 owns `work.list`; the API/MCP follow-up owns `entities.get` and resources. Keep the existing MCP detail tools until both replacement operations pass the contract suite and staging smoke test. Do not hold up the existing P5 gate or P8 board wiring for the catalog switch. Use direct host-qualified legacy RPC compatibility only while known callers need it; remove obsolete mounts after migration. This is not authorization to deploy or change DNS, secrets, or production data.

Contract tests pin mounted RPCs, generated examples and CLI parity, exact MCP allowlist/output, scope/role boundaries, cross-org and source visibility, snapshot/cursor behavior and budgets. Cover old/new MCP grants on cutover and rollback, unchanged issuer and provider callback URLs, and session proxy behavior. Exercise direct and nested reads of unseen and hidden subjects, a sole deployment receipt that is hidden or linked only through `auto` and must not yield a shipped state, and a run credential reading an event but not its source record. The synthetic staging MCP smoke test covers OAuth discovery, initialize, list/call and resource read. A Workspace token cannot read a Ledger URI and a Ledger read grant cannot invoke an admin method. Score the P5 question set on correct work/tier and citeable receipts, including ambiguous identity and incomplete coverage.

**Deferred:** arbitrary query syntax, graph traversal, raw-payload search, new ranking and cross-org aggregation carry additional exposure, cost or storage without improving the first investigation loop. Provider/backfill and trigger capabilities remain subject to their own phase gates. New mutation replay storage, if needed, is a Phase 2 decision.

## Benchmarks

`bun run bench:ledger` seeds one org in a private Postgres (no Docker or secrets) with people, Slack threads, Linear tickets, PRs and deploys, waits for the linker to settle, then times every core read and each MCP tool through the real HTTP stack. It prints p50/p95/p99 and response tokens (bytes / 4) per read, marks each against the [§7.2](plan.md#72-targets-and-measurements) p95 targets and the 8k-token budget (3k for `tools/list`), writes `.e2e/ledger-bench-local.json` with a sample of each response, and exits 1 on any miss. Flags: `--events` (default 10,000; `--events 1000000` for the plan scale), `--runs`, `--warmup`, `--query`, `--out`.

`bun run bench:ledger:remote` runs the same reads, read-only, against `https://api.avazal.com` (or `--url`, or `LEDGER_API_URL`) with `AVAZAL_LEDGER_API_KEY`, an `avl_` key with `ledger:read`. Without a key it exits 2 and sends nothing. It picks its work item and person from the org the key reads.

`apps/ledger-api/tests/mcp-budgets.integration.test.ts` runs in `bun run test:integration`: on a 400-event seeded org every MCP tool result and `tools/list` must fit its token budget, and `tools/list` must name six tools. It asserts no timings.

Measured on 2026-12-07 at 10,000 events, 100 runs each, in a 16-core gVisor cloud sandbox. Seeding and settling took 261 s, so 100k takes about 45 minutes here and 1M was not run. These are end-to-end HTTP times including auth and serialisation, not the single-query SQL times §7.2 records, so a miss here is a lead, not a verdict on the plan's numbers.

| Read | p50 ms | p95 ms | Target p95 | Tokens |
|---|---|---|---|---|
| `events.search` browse | 47.8 | 52.9 | — | 3,857 |
| `events.search` "checkout timeout" | 46.0 | 54.2 | < 200 ✓ | 3,377 |
| `events.search` type prefix | 50.8 | 55.2 | < 20 ✗ | 3,532 |
| `work.list` | 120.4 | 125.7 | — | 2,857 |
| `work.get` | 112.8 | 119.6 | < 50 ✗ | 1,482 |
| `entities.get` work | 198.3 | 208.1 | < 50 ✗ | 1,440 |
| `timeline.get` | 32.5 | 38.2 | < 20 ✗ | 3,885 |
| `people.find` | 88.0 | 97.2 | — | 367 |
| `inbox.list` | 77.0 | 87.4 | — | 5,921 |
| MCP `initialize` | 2.0 | 6.5 | — | 193 |
| MCP `tools/list` | 1.8 | 5.7 | — | 2,599 of 3,000 ✓ |
| MCP `work_list`, limit 100 | 264.6 | 279.0 | — | 5,664 ✓ |
| MCP `events_search`, limit 100 detailed | 322.4 | 332.5 | — | 4,489 ✓ |
| MCP `inbox_list` | 80.3 | 86.0 | — | 5,921 ✓ |

Each MCP tool call costs its RPC plus 2–8 ms. Every response fits 8k tokens. `work.get` and `entities.get` grew from 39 and 118 ms at 2,000 events to 120 and 208 ms at 10,000, so they are not yet bounded by work-item size as §7.2 assumes; they are the first reads to profile. MCP requests carry `x-avazal-budget`, and only those pages are refetched at half the limit when over the token budget, so a 100-item detailed search through MCP costs three searches. Dashboard and API-key reads get the page they asked for, up to 100 items.

The benchmark found two defects, both fixed. With JIT on, Postgres spent about 813 ms compiling one 5 ms ledger query, so `ledger_runtime` now runs with `jit = off`. And once the linker had stamped 2,000 newer `avazal.work.*` lifecycle events, a browse with no type filter scanned only those, skipped all of them, and fell through to the time-boxed tail: a 100-item page came back empty with `older: "truncated"`. The head scan now applies the feed filter itself, so lifecycle events and deliveries no longer use up its 2,000 rows.

## Reference decisions

- **RPC:** [Slack Web API](https://docs.slack.dev/apis/web-api/) and [tRPC's HTTP mapping](https://trpc.io/docs/rpc) are precedents for dotted names. [Connect](https://connectrpc.com/docs/protocol/) shows plain JSON and HTTP status codes; [oRPC](https://v1.orpc.dev/docs/contract-first/define-contract) separates the typed contract from adapters. Keep [Effect HttpApi](https://effect.website/docs/v3/api/platform/HttpApiEndpoint) rather than replacing a working transport with [Effect RPC](https://effect.website/docs/v3/api/rpc/Rpc). The Ledger HTTP interface is not compatible with these other wire protocols. [JSON-RPC 2.0](https://www.jsonrpc.org/specification) is the MCP envelope only.
- **Contracts:** [Google AIP-122](https://google.aip.dev/122) motivates stable, typed resource names; [AIP-158](https://google.aip.dev/158) motivates opaque tokens that confer no authorization. [Stripe](https://docs.stripe.com/api/pagination) demonstrates cursor paging, [opt-in expansion](https://docs.stripe.com/expand), [mutation replay](https://docs.stripe.com/api/idempotent_requests) and [intentional versioning](https://docs.stripe.com/api-versions). Borrow the constraints, not Stripe's wire shapes or dated versions. The sequence watermark is Ledger-specific.
- **Agents:** [Linear GraphQL](https://linear.app/developers/graphql) and [Linear MCP](https://linear.app/docs/mcp) show why product APIs and agent workflows need not match. [Notion](https://developers.notion.com/guides/mcp/tools-search-reference) and [Atlassian](https://developer.atlassian.com/cloud/rovo-mcp/guides/supported-tools/) separate discovery from detail. [Sentry](https://github.com/getsentry/toolkit) centers investigation; [GitHub](https://github.com/github/github-mcp-server/blob/main/docs/server-configuration.md) demonstrates read-only catalog selection. [Anthropic](https://www.anthropic.com/research/writing-tools-for-agents) and [OpenAI](https://developers.openai.com/plugins/plan/tools) motivate few tools, bounded results and actionable instructions. Exact OpenAI-specific search/fetch conventions are client integrations, not core MCP.
- **Protocol:** Follow the pinned MCP revision's [tools](https://modelcontextprotocol.io/specification/2025-11-25/server/tools), [resources](https://modelcontextprotocol.io/specification/2025-11-25/server/resources) and [authorization](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization). [RFC 9728](https://www.rfc-editor.org/rfc/rfc9728.html) determines the path-suffixed resource metadata location. [RFC 8414](https://www.rfc-editor.org/rfc/rfc8414.html) determines the metadata URL for the path-based issuer.
