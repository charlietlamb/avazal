# Agent access: API keys, OAuth, OpenAPI, MCP and CLI

Make everything a member can do in the dashboard available to agents, through one authenticated API, one scope model and one set of domain services.
This plan supersedes access [A5](access-implementation.md#a5) and owns the delegated-auth and MCP transport half of Brain [B5](brain-v1-implementation.md#expose-the-same-knowledge-service-through-authenticated-mcp-b5). Brain B5 now only registers its knowledge tools on the server built here.
The plan authorizes no implementation, deployment or merge by itself.

## How to read this

One phase is one PR and one verifiable change. Each checkbox names its evidence. Check a box only when that evidence exists: a file, a test run, a trace or a SHA.

Read **The shape** first. Every phase reuses the types defined there. Appendix A lists the prototype facts each phase depends on, Appendix B the rejected alternatives, Appendix C the risks and Appendix D the sources.

Tests alone don't verify a PR. A PR is verified when its unit, live and perf boxes are all checked.

| Phase | Deliverable | Depends on |
| --- | --- | --- |
| E0 | Prototype evidence for Better Auth 1.6.33 plugins and the Effect MCP registry | None |
| E1 | `Agent` principal, agent scopes and a scope annotation on every endpoint | None |
| E2 | Better Auth API keys, resolved in `Authentication`, with a Settings page | E1 |
| E3 | Published API: `/v1/openapi.json`, docs page and the agent-shaped gaps (mail search, cursors) | E1 |
| E4 | Better Auth OAuth 2.1 provider: consent, organization choice, bearer tokens, connected apps | E0, E1 |
| E5 | `/mcp`: stateless Streamable HTTP over the Effect MCP registry, with task-level tools | E0, E3, E4 |
| E6 | `avazal` CLI on `HttpApiClient.make(AvazalApi)` with device login | E2 or E4 |
| E7 | Better Auth 1.7 upgrade and Client ID Metadata Documents | E5 |

E2 and E3 can run in parallel after E1. E4 can start once E0 has proved the provider config.

## Where we are

- **The API already covers the dashboard.** `AvazalApi` in `packages/schema/src/api/avazal-api.ts` declares about 193 `HttpApiEndpoint`s under `/v1`. Handlers in `apps/server/src/routes/**` are thin and call domain services with the member, e.g. `inbox.page(member, …)` in `apps/server/src/routes/mail/inbox.ts`.
- **Only browsers can authenticate.** `AuthenticationLive` in `apps/server/src/routes/authentication.ts` reads the Better Auth cookie, calls `Membership.resolve` (which heals the active org) and checks `Billing.hasAccess`. There are no keys, bearer tokens or OAuth clients.
- **There's no MCP server, OpenAPI document or CLI.** `brain-v1-status.md` lists MCP as not started.
- **Some gaps aren't in the API.**
  - Slack actions that need the desktop web session (`slackAction`, `writeSlackListView`, `sendSlackTyping`, the import engine in `packages/schema/src/desktop/desktop.ts`) have no server equivalent.
  - Mail has no search or cursor, only `tab`/`label` plus `limit`.
  - Org admin (invites, roles, sessions) lives on Better Auth's `/api/auth/*`.
- **The web client repeats paths.** It uses hand-written `fetch` helpers with path strings (`apps/web/src/contacts/contacts-api.ts`) instead of `HttpApiClient`. New clients in this plan derive from `AvazalApi`, so they never repeat a path.

## First slice: what shipped

The public agent API is RPC-style, like [Autumn's API](https://docs.useautumn.com): every operation is `POST /v1/<resource>.<action>` with a JSON body, e.g. `POST /v1/threads.list`, `POST /v1/messages.send`, `POST /v1/search.query`. The dashboard keeps its REST-shaped `/v1/*` routes; the public operations delegate to those same handlers in-process, so there is one implementation per action.

- **Contract.** `PublicApi` in `packages/schema/src/public/*` declares each operation once with its payload, success and error schemas and its `RequiredScope`. `packages/schema/src/public/catalog.ts` reflects it into `REQUIRED_SCOPES` and `PUBLIC_OPERATIONS`, which the auth middleware, MCP and the CLI all read.
- **Keys.** Better Auth `@better-auth/api-key` with the `avz_` prefix, hashed at rest, org and optional `identityId` in metadata. Keys are managed through `AgentCredentials` behind `/v1/agents/keys` and Settings → API keys.
- **Auth.** `AgentAuthentication` accepts `x-api-key` or `Authorization: Bearer avz_…`, looks up the live membership for the key's org, runs `AgentRefinement`, checks billing, then checks the operation's scope. The live member (and its current role) flows into the dashboard handlers, so an agent never exceeds its member.
- **Docs.** `/v1/openapi.json` and Scalar at `/v1/docs`.
- **Pagination.** Every list and search operation (`rpcList`) takes `cursor` and `limit` (50 by default, at most 100) and returns `{ items, nextCursor }`, with `nextCursor: null` on the last page. Cursors are opaque, keyset-based and bound to the operation and its filters, so reusing one with different filters is a 400 `InvalidCursor`.
- **MCP.** Stateless streamable HTTP at `/mcp` (protocol versions from the SDK, latest 2025-11-25). Tools are generated from `PUBLIC_OPERATIONS` (`threads.list` becomes `threads_list`) with input and output schemas and read-only, destructive and open-world hints, filtered to the key's scopes, and call the same RPC handlers. Records are resources (`avazal://threads/{threadId}`, `avazal://documents/{id}` and so on, with documents listed by cursor), and `triage_inbox`, `draft_reply`, `catch_up_chat` and `prepare_meeting` are prompts. Requests with a foreign `Origin` are refused.
- **CLI.** `apps/cli` (`@avazal/cli`, binary `avazal`): `avazal threads.list --limit 5`, `avazal describe threads.get`, `avazal ops`, `avazal mcp`.

Still to do from this plan: OAuth 2.1 consent and connected apps (E4) with protected-resource metadata for MCP, `IdentityRefinementLive` from the identities plan, and CIMD (E7).

## Principles this plan holds to

1. **Better Auth owns every credential.** It owns users, orgs, roles, sessions, API keys, OAuth clients, consents, tokens and JWKS. Avazal writes no credential table, hash or token format of its own.
2. **One middleware.** `Authentication` stays the only HTTP middleware. It learns two more credential readers and still provides `CurrentMember`. There's no second middleware, no mocked session and no `enableSessionForAPIKeys`.
3. **One scope model.** Agent scopes are Better Auth access-control statements, in the same file as today's org permissions. API-key `permissions`, OAuth scope strings, endpoint annotations and MCP tool annotations are all derived from that one definition.
4. **Agents never exceed their member.** Effective authority is the member's role ∩ the credential's scopes. Membership is checked on every request with exact `Membership.lookup`, so it never heals into another org.
5. **One domain path.** HTTP handlers and MCP tools call the same services. A tool can't contain business logic its endpoint lacks. When a handler holds logic, the logic moves into the service first.
6. **Fail closed.** An endpoint with no scope annotation is unreachable by agents, and a test enumerates `AvazalApi` to keep it that way.
7. **Fewer, better tools for MCP.** Task-level, namespaced tools with concise output. The raw 193 endpoints stay on OpenAPI for code-writing agents and the CLI.

## The shape

### Principal

This adopts the `Agent` and `OrgPrincipal` already designed in [access.md](access.md#principal). There's one addition, `credential`, so revocation and audit know which Better Auth row to act on.

`packages/schema/src/principal.ts`

```ts
const memberFields = { userId: UserId, organizationId: OrganizationId, memberId: MemberId, role: OrganizationRole };
export const Member = Schema.TaggedStruct("Member", memberFields);

export const AgentId = AuthId("AgentId");
export const AgentCredential = Schema.Literal("apiKey", "oauth");
export const Agent = Schema.TaggedStruct("Agent", {
  ...memberFields,
  agentId: AgentId,
  credential: AgentCredential,
  scopes: AgentScopes,
  identityId: Schema.optional(AgentIdentityId),
});

export const OrgPrincipal = Schema.Union(Member, Agent);
export class CurrentMember extends Context.Tag("@avazal/schema/CurrentMember")<CurrentMember, OrgPrincipal>() {}
```

- `AgentId` is the Better Auth row the agent is revoked by: the `apikey` id for keys and the `oauthConsent` id for OAuth grants. There's no agents table. Persona and identity state (`agent-identities.md`, planned separately) will reference `AgentId` rather than redefine it.
- About 227 service signatures take the structural `Session` (`{ userId, organizationId }`). `Agent` is a superset, so they compile unchanged. The 83 that take `member: Member` widen to `OrgPrincipal` where they only read `memberFields`, and keep `Member` where only a human may act. Grants and keys are human-only.

### Scopes

Agent scopes are Better Auth statements. Today's statements in `packages/schema/src/access/org-permissions.ts` gain the product resources a member already reaches natively:

```ts
const statements = {
  ...defaultStatements,
  billing: [...], sendingDomain: [...], connection: [...], share: [...], agent: ["manage"], audit: ["read"], chatImport: ["manage"],
  mail: ["read", "write", "send"],
  chat: ["read", "write"],
  calendar: ["read", "write"],
  documents: ["read", "write"],
  contacts: ["read", "write"],
} as const;
```

- **Roles.** `member`, `admin` and `owner` all get the new product statements, because every member can already do these things in the dashboard. The existing admin-only statements are unchanged.
- **`AgentScopes`.** This is `Schema.Record({ key: AgentResource, value: Schema.Array(AgentAction) })`, the exact shape Better Auth api-key `permissions` stores. It is derived from `statements` minus `UNDELEGABLE = ["agent", "member", "invitation", "organization"]`, so no agent can mint agents or manage people.
- **OAuth scope strings.** `mail:read`, `mail:send` and so on are produced by `toOAuthScopes(statements)` and parsed back by `fromOAuthScopes`. One module, `packages/schema/src/access/agent-scopes.ts`, holds both directions. OAuth `scopes` and `scopes_supported` come from it.
- **One check.** `allows(principal, wanted)` returns `permits(principal.role, wanted)`, and also requires `scopesInclude(principal.scopes, wanted)` when `principal._tag === "Agent"`. `requirePermission` in `apps/server/src/http/permit.ts` calls `allows`. Nothing else checks scopes.

### Endpoint annotation

`packages/schema/src/access/agent-access.ts`

```ts
export class AgentAccess extends Context.Tag("@avazal/schema/AgentAccess")<
  AgentAccess,
  { readonly resource: AgentResource; readonly action?: AgentAction } | "internal"
>() {}
```

- **Groups.** Each group is annotated once: `.annotate(AgentAccess, { resource: "mail" })`.
- **Actions.** If an endpoint doesn't name one, it's `read` for `GET` and `write` otherwise. Endpoints that need a narrower action override it, e.g. `send` with `.annotate(AgentAccess, { resource: "mail", action: "send" })`.
- **Internal endpoints** are annotated `"internal"` and `OpenApi.Exclude`: webhooks, image proxy, realtime heartbeat and typing, desktop import routes, dev routes.
- **Enforcement.** `Authentication` builds a `(method, path) → AgentAccess` table once from `HttpApi.reflect(AvazalApi)`. Per request it reads `HttpRouter.RouteContext`, which is available inside endpoint middleware (`handlerToRoute` in `@effect/platform` 0.97). Agents get `Forbidden` on `"internal"` routes, on unannotated routes and on missing scopes. Members are unaffected.

### Credentials

| Header | Reader | Credential | Membership |
| --- | --- | --- | --- |
| Cookie (Better Auth session) | `memberFromSession` (today's code) | Browser session | `resolve`, may heal the active org |
| `x-api-key: avz_…` | `agentFromKey` | Better Auth user-owned API key, `metadata.organizationId` | `lookup(userId, organizationId)`, exact |
| `Authorization: Bearer <JWT>` | `agentFromAccessToken` | Better Auth OAuth access token, `aud` = the resource, org from the consent reference | `lookup`, exact |

- **Precedence.** A request with `x-api-key` or `Authorization` ignores cookies, so a browser session never mixes with an agent credential.
- **Billing.** All three paths share the `Billing.hasAccess` check.
- **The service seam.** One Effect service, `AgentCredentials` (`packages/auth/src/agents/agent-credentials.ts`), wraps the Better Auth calls with `Effect.tryPromise`, a span per method and no secret in any annotation:
  - `verifyKey`
  - `verifyAccessToken`
  - `createKey`
  - `listKeys`
  - `revokeKey`
  - `listGrants`
  - `revokeGrant`

  `Authentication` and the agents endpoints depend on it. Nothing else calls `auth.api.*Key*` or the OAuth endpoints.
- **The extension seam.** `createKey` takes optional `identityId` metadata, which it stores and returns as `Agent.identityId` (an optional field). `agentFromKey` and `agentFromAccessToken` end with one `AgentRefinement` service:

  ```ts
  refine: (agent: Agent) => Effect<Option<Agent>>
  ```

  Its default layer returns `Option.some(agent)`. `agent-identities.md` provides a layer that attaches the identity and intersects its permissions into `scopes`. `None` means `Unauthorized`. Refinement can only narrow scopes, never widen them; a property test asserts that.

### Surfaces

| Surface | Path | Audience | Who uses it |
| --- | --- | --- | --- |
| HTTP API | `https://api.avazal.com/v1/*` | `https://api.avazal.com/v1` | Dashboard, CLI, scripts, code-writing agents |
| OpenAPI | `/v1/openapi.json`, `/v1/docs` | public | Codegen, agents reading the contract |
| MCP | `https://api.avazal.com/mcp` | `https://api.avazal.com/mcp` | Claude, ChatGPT, Cursor and other MCP clients |
| Better Auth | `/api/auth/*` | n/a | Login, consent, keys, OAuth endpoints, JWKS |
| Discovery | `/.well-known/oauth-protected-resource/{v1,mcp}`, `/.well-known/oauth-authorization-server` | public | MCP and OAuth clients |

Each surface is its own RFC 8707 resource, so a token minted for `/mcp` doesn't work on `/v1`, and the other way round.

### MCP tools

Tools are `AiTool.make` definitions with input and output schemas imported from `packages/schema`. No schema is redefined for MCP. Annotations come from the same `AgentAccess` (`Readonly` for reads, `Destructive` for send and delete, `Idempotent` where the service is). Each handler is a single call into the service its HTTP endpoint already uses.

| Namespace | Tools (v1) | Service |
| --- | --- | --- |
| `avazal_` | `whoami`, `search`, `events_list` | `Membership`, refs search, mail/chat event lists |
| `mail_` | `list_threads`, `search_threads`, `read_thread`, `update_thread`, `draft_reply`, `send` | `Inbox`, `ThreadView`, `ThreadActions`, drafts, compose |
| `chat_` | `list_conversations`, `read_messages`, `post_message`, `edit_message`, `react` | chat read and write services |
| `calendar_` | `list_events`, `read_event`, `respond`, `suggest_times`, `confirm_time` | calendar, scheduling |
| `documents_` | `list`, `read`, `save`, `publish` | documents |
| `contacts_` | `search`, `read`, `update` | contacts |

- **Output.** Every list tool takes `cursor`, `limit` and `response_format: "concise" | "detailed"`. Concise drops bodies and returns IDs plus one line per item.
- **Errors.** Errors are `CallToolResult` with `isError` and a corrective message, e.g. "scope `mail:send` missing, reauthorize with it". Missing visibility reads as not found, never as a count.
- **Unsupported.** Desktop-only Slack actions aren't tools. `avazal_whoami` lists them under `unsupported` so an agent knows rather than guesses.

Brain B5 adds `knowledge_*` tools to the same toolkit later. It doesn't get a second server.

## Program checklist

- [ ] Charlie approves this plan and the open decisions in Appendix C. Evidence: approving comment on the plan PR.
- [ ] Run each phase as its own branch off the previous phase. Check it against `AGENTS.md` and `CLAUDE.md`: `bun run fix`, `bun run check`, `bun run typecheck`, `bun run knip`, `bun run test`, plus the phase's integration tests with Docker.
- [ ] Read `.agents/skills/effect`, `effect-composition` and `code-standards` before each phase.
  - New services are a `Context.Tag` plus `Layer`, with one `Effect.withSpan` per exported method.
  - Schemas sit at every boundary and types derive from them.
  - Files stay under about 150 lines, and there are no `//` comments.
- [ ] Never log or annotate a key, token, JWT, client secret or cookie. Log `agentId`, `credential`, `clientId` and the key `start` prefix only. Evidence: `rg` over the phase diff for those names in log and annotate calls.
- [ ] Charlie lands each PR. Phases append to a stack and nothing merges on its own.

## Prove the plugin and MCP facts before building (E0)

**Depends on.** None. Throwaway branch, not merged. Its output is Appendix A with SHAs.

**Build.**

- [ ] Install `@better-auth/api-key@1.6.33` and `@better-auth/oauth-provider@1.6.33` (both peer `better-auth ^1.6.33`) in a scratch copy of `packages/auth`, and generate the migration with the existing drizzle adapter flow.
- [ ] **API key.** Create a user-owned key with `metadata.organizationId` and `permissions`, verify it with `verifyApiKey({ body: { key, permissions } })`, revoke it, and record the rate-limit response.
- [ ] **OAuth provider.** Run `oauthProvider` with `jwt({ disableSettingJwtHeader: true })`, the JWT `/token` route disabled, `resources` for `/v1` and `/mcp`, and `postLogin.shouldRedirect` plus `consentReferenceId` for the org choice.
  - Record whether the consent reference reaches `customAccessTokenClaims`. If it doesn't, record the fallback: look up the `oauthConsent` row by `azp` and `sub`.
- [ ] **Token check.** Verify a token with `verifyAccessToken` from `@better-auth/core/oauth2` with `verifyOptions: { issuer, audience }`, `jwksUrl` and `scopes`. Record that a session JWT and a token for the other resource are both rejected.
  - `verifyAccessTokenRequest` and `createResourceServerChallenge` in the current docs don't exist in 1.6.33.
- [ ] **Registration.** Connect Claude (web) and the MCP Inspector using dynamic client registration with public clients only. Record which registration each client attempts.
- [ ] **MCP registry.** Build `McpServer.layer` from `@effect/ai` 0.37.0, `registerToolkit` one tool, then call `callTool` from an HTTP handler that provides `CurrentMember`. Record that the handler sees the caller's `CurrentMember`: `registerToolkit` provides its captured context with `Effect.provide`, which should merge rather than replace.

**You see.** Appendix A filled with pass or fail per item, versions and a SHA.

**Verify, unit.** Scratch tests in the branch, linked from Appendix A.

**Verify, live.** Claude completes the OAuth flow against the scratch server and lists one tool.

**Verify, perf.** Record `verifyApiKey` and local `verifyAccessToken` p50 and p95 over 200 calls. Budget: under 5 ms local JWT verification and under 15 ms key verification, warm.

**Merge.** Not merged. The plan PR is updated with Appendix A, and E2, E4 and E5 change to match anything that failed.

## Add the Agent principal, agent scopes and endpoint annotations (E1)

**Depends on.** None.

**Files.**

- [ ] Edit `packages/schema/src/principal.ts`: `AgentId`, `AgentCredential`, `Agent`, `OrgPrincipal`, with `CurrentMember` widened.
- [ ] Edit `packages/schema/src/access/org-permissions.ts`: the product statements, and the roles that get them.
- [ ] Create `packages/schema/src/access/agent-scopes.ts`: `AgentResource`, `AgentAction`, `AgentScopes`, `UNDELEGABLE`, `toOAuthScopes`, `fromOAuthScopes`, `scopesInclude`, `allows`.
- [ ] Create `packages/schema/src/access/agent-access.ts`: the `AgentAccess` annotation and `agentAccessTable(api)`.
- [ ] Edit every group in `packages/schema/src/**/api/*.ts` to add one `AgentAccess` annotation, plus endpoint overrides for `send`, internal routes and `OpenApi.Exclude`.
- [ ] Edit `apps/server/src/http/permit.ts` to call `allows`, and `apps/server/src/routes/authentication.ts` to enforce the table for agents.
- [ ] Widen `member: Member` to `OrgPrincipal` where only `memberFields` are read.

**Build.**

- [ ] Agents can't authenticate yet. `Agent` exists only in types and tests, so behaviour for members is byte-for-byte unchanged.
- [ ] Build `agentAccessTable` once at layer construction, not per request.

**You see.** No product change. The parity test lists every endpoint with its resource and action.

**Verify, unit.**

- [ ] `agent-scopes.test.ts`: round-trips between Better Auth `permissions` and OAuth scope strings. `UNDELEGABLE` never appears in `scopes_supported`. `allows` is `role ∩ scopes` for every role.
- [ ] `agent-access.test.ts`: reflects `AvazalApi` and fails if any endpoint lacks an `AgentAccess`, or if an `"internal"` one lacks `OpenApi.Exclude`. This is the parity guard.
- [ ] `apps/server/tests/routes.test.ts` and `auth/authentication.integration.test.ts` still pass unchanged.

**Verify, live.** Boot the cloud stack (`scripts/cloud/session.sh`), sign in and click through mail, chat, calendar, documents and settings with no new errors in server logs.

**Verify, perf.** Request p95 on `GET /v1/mail/threads` and `GET /v1/chat/sidebar` is within noise of trunk: 5 warmups, 30 runs each.

**Merge.** CI green. Charlie lands.

## Let members create API keys that act as capped agents (E2)

**Depends on.** E1.

**Files.**

- [ ] Edit `packages/auth/src/auth.ts` to add `apiKey(agentKeyOptions)` from `@better-auth/api-key`. Create `packages/auth/src/agents/api-key-options.ts`:
  - `references: "user"`
  - `defaultPrefix: "avz_"`
  - `enableMetadata: true`
  - `keyExpiration` with a 90-day default and a 365-day maximum
  - a per-key `rateLimit`
  - `enableSessionForAPIKeys` left off
- [ ] Generate the drizzle migration for the `apikey` table with the existing auth-schema flow in `packages/db`.
- [ ] Create `packages/auth/src/agents/agent-credentials.ts`: the `AgentCredentials` tag and layer, with key methods only in this phase.
- [ ] Split `apps/server/src/routes/authentication.ts` into `authentication/index.ts` (credential dispatch plus billing), `member-from-session.ts` (today's code, moved) and `agent-from-key.ts`.
- [ ] Create `packages/schema/src/agents/api.ts` with `AgentsApi`: `GET /v1/agents/keys`, `POST /v1/agents/keys` and `DELETE /v1/agents/keys/:agentId`. Add it to `AvazalApi`, annotated `"internal"` so agents can't manage keys. Create `apps/server/src/routes/agents.ts`.
- [ ] Create `apps/web/src/settings/agents/` for the Settings → Agents section. Follow `settings-sections.ts`, the design system, shared dropdowns for scope choices and no native `<select>`.

**Build.**

- [ ] **Creating a key.** The endpoint runs `requirePermission({ agent: ["manage"] })` per [access.md](access.md#agents). It rejects requested scopes the creator's role doesn't permit, then calls `createKey({ userId, metadata: { organizationId }, permissions, expiresIn, name })`. It returns the secret once.
- [ ] **Reading a key.** `agentFromKey`:
  1. `verifyKey(key)`
  2. decode `metadata.organizationId`
  3. `Membership.lookup(userId, organizationId)`
  4. `Agent.make({ ...member, agentId: key.id, credential: "apiKey", scopes: key.permissions })`

  Any `None` along the way is `Unauthorized`, and the response doesn't say why.
- [ ] **Listing and revoking.** Users list and revoke only their own keys. Admins list and revoke any key in the org, matched on `metadata.organizationId`.
- [ ] **Removal.** A member's departure needs no hook. The next request fails `lookup`. Remaining keys are deleted in the existing `member_departures` cleanup, so nothing dormant remains.

**You see.** Settings → Agents creates a key, shows it once, lists it with its `start` prefix, scopes, last used and expiry, and revokes it. `curl -H "x-api-key: …" /v1/mail/threads` works.

**Verify, unit.** Create `apps/server/tests/auth/agent-key.integration.test.ts`:

- [ ] a key reads within its scopes
- [ ] it gets 403 outside its scopes and on `"internal"` routes
- [ ] an admin key used by a `member`-role owner is capped at `member`
- [ ] after the owner's role is downgraded, the next call shrinks with no re-issue
- [ ] after the owner leaves, the next call is 401
- [ ] a revoked key is 401
- [ ] an expired key is 401
- [ ] a cookie plus a key resolves as the key
- [ ] switching the active org in the browser leaves the key's org unchanged
- [ ] billing pending is `AccessPending` for both paths

**Verify, live.** On the cloud stack, create a key in the UI, run five scripted calls (read the inbox, draft a reply, send, a forbidden admin call, a call after revoke) and save the responses with secrets redacted.

**Verify, perf.** Keyed `GET /v1/mail/threads` p95 against the cookie path: the delta is under 15 ms warm. The Better Auth rate limit returns 429 at the configured ceiling.

**Review gate.** Screenshots of Settings → Agents in light and dark, created and revoked.

**Merge.** CI green, Docker integration tests run. Charlie lands.

## Publish the API contract and fill the agent-shaped gaps (E3)

**Depends on.** E1.

**Files.**

- [ ] Create `apps/server/src/routes/openapi.ts`, which serves `OpenApi.fromApi(AvazalApi)` at `/v1/openapi.json` and `HttpApiScalar` at `/v1/docs`.
  - The document carries `servers`, security schemes for `x-api-key` and OAuth with the scopes from `toOAuthScopes`, and a per-operation `x-avazal-scope`.
  - The security schemes are set through `OpenApi.annotations` or `OpenApi.Transform` on `AvazalApi`. `Authentication` doesn't become a `HttpApiSecurity` middleware, because it needs every header.
- [ ] Edit `packages/schema/src/mail/api/inbox.ts` and `packages/ai/src/services/inbox.ts` to add `q` (the provider search query, run through the existing Gmail sync) and an opaque `cursor` to `threads`.
- [ ] Add `cursor` or `after` wherever an agent-facing list returns `limit` only. The audit is in Appendix E. Chat and mail events already take `after`.
- [ ] Add a client-supplied idempotency key to chat `POST …/messages`, if E0 shows retries can double-post. Mail send is already idempotent on `composeId`.

**Build.**

- [ ] Handlers stay thin. Pagination and search live in the services, so E5's tools inherit them.
- [ ] `OpenApi.Exclude` covers every `"internal"` endpoint. The E1 guard test also asserts the published document contains none.

**You see.** `/v1/docs` renders the public contract. Mail search returns the same threads as the dashboard search for the same query.

**Verify, unit.**

- [ ] A snapshot test of the operation list in `openapi.json`.
- [ ] Inbox cursor tests: stable order, no duplicates across pages, an invalid cursor is 400.
- [ ] `bunx @redocly/cli lint` on the generated document in CI, with no errors.

**Verify, live.** Generate a TypeScript client from the document with `openapi-typescript` and run the five E2 calls through it.

**Verify, perf.** `/v1/openapi.json` builds once at startup, the response is cached, and p95 is under 20 ms. Searched inbox p95 is within 10% of the unsearched inbox.

**Merge.** CI green. Charlie lands.

## Let users connect apps with OAuth 2.1 and consent (E4)

**Depends on.** E0 and E1.

**Files.**

- [ ] Edit `packages/auth/src/auth.ts` to add `jwt({ disableSettingJwtHeader: true })` with `/token` disabled, and `oauthProvider(agentOAuthOptions)`.
- [ ] Create `packages/auth/src/agents/oauth-options.ts` with these options:
  - `loginPage` and `consentPage` on the web app
  - `scopes` from `toOAuthScopes` plus `offline_access`
  - `resources` and `validAudiences` for the two surfaces
  - `allowDynamicClientRegistration`, for public clients only (`token_endpoint_auth_method: "none"`)
  - `postLogin.shouldRedirect`, true when the user has more than one membership
  - `postLogin.consentReferenceId`, which returns the chosen `organizationId` and fails when there is none
  - `customAccessTokenClaims`, which puts the org in the token. If E0 showed the reference isn't available there, the claim is resolved from `oauthConsent` instead.
- [ ] Generate the migration for the `oauthClient`, `oauthAccessToken`, `oauthRefreshToken`, `oauthConsent` and `jwks` tables.
- [ ] Extend `AgentCredentials` with `verifyAccessToken`, `listGrants` and `revokeGrant`. Create `apps/server/src/routes/authentication/agent-from-token.ts`.
- [ ] Create `apps/server/src/routes/well-known.ts` for the protected-resource metadata of `/v1` and `/mcp`, from `oauthProviderResourceClient().getProtectedResourceMetadata`, and route `/.well-known/*` in `apps/server/src/routes/index.ts`.
- [ ] Create `apps/web/src/oauth/` with consent and organization-choice pages on `oauthProviderClient`. Reuse the existing sign-in page as `loginPage`.
- [ ] Settings → Agents gains "Connected apps", which lists and revokes consents.

**Build.**

- [ ] **Reading a token.** `agentFromAccessToken`:
  1. `verifyAccessToken(token, { verifyOptions: { issuer, audience: surface }, jwksUrl, scopes })`
  2. require `typ` `at+jwt` and `azp`
  3. `Membership.lookup(sub, org)`
  4. `Agent.make({ …, agentId: consentId, credential: "oauth", scopes: fromOAuthScopes(scope) })`
- [ ] **Token lifetime.** Access tokens last 10 minutes, so revocation and role changes take effect within that window even with local JWT checks. Membership is rechecked on every request anyway. Refresh tokens rotate.
- [ ] **Challenges.** A 401 on `/v1` and `/mcp` sends `WWW-Authenticate: Bearer resource_metadata="…", scope="…"`. A 403 for a missing scope sends `error="insufficient_scope"` with the missing scopes, per RFC 6750 §3.1.
- [ ] **Token types.** A bearer is accepted only as an OAuth access token for this surface. A session JWT, a Gmail or Slack token, or a token for the other surface is rejected. That makes token passthrough impossible.

**You see.** The MCP Inspector connects:

1. sign in
2. pick an org
3. consent to the listed scopes
4. call `/v1` and `/mcp` with their tokens

"Connected apps" shows the client and revokes it.

**Verify, unit.** Create `apps/server/tests/auth/agent-oauth.integration.test.ts`:

- [ ] PKCE is required, and `plain` is rejected
- [ ] a wrong audience, a wrong issuer, an expired token and a session JWT are all 401
- [ ] after consent for org A, switching the browser to org B doesn't move the grant
- [ ] a downgraded role shrinks the next call
- [ ] a revoked consent fails on the next refresh and after the access token expires
- [ ] a missing scope is 403 with an `insufficient_scope` challenge
- [ ] `UNDELEGABLE` scopes can't be requested

**Verify, live.** Connect Claude (web) as a custom connector to the cloud stack's public URL and complete the flow. Save a redacted trace and screenshots of the consent and org-choice pages.

**Verify, perf.** Bearer `GET /v1/mail/threads` p95 against the cookie path: the delta is under 5 ms warm, because JWKS is cached.

**Review gate.** Screenshots of the consent, org choice and connected apps, in light and dark.

**Merge.** CI green. Charlie lands.

## Serve MCP from the same services (E5)

**Depends on.** E0, E3 and E4.

**Files.**

- [ ] Create `apps/server/src/mcp/`:
  - `toolkit.ts`, the `AiToolkit` of the v1 tools
  - `tools/<namespace>.ts`, one file per namespace with its handlers
  - `transport.ts`, stateless Streamable HTTP
  - `route.ts`, which mounts `POST /mcp` behind `Authentication`
- [ ] Edit `apps/server/src/routes/index.ts` to route `/mcp`. Annotate MCP as one `AgentAccess` resource per tool, reusing the E1 statements.
- [ ] Create `apps/server/tests/mcp/mcp.integration.test.ts`.
- [ ] Create `apps/docs/mcp.mdx` with only the verified capabilities.

**Build.**

- [ ] **Transport.** `transport.ts` decodes one JSON-RPC message with `@effect/ai` `McpSchema` and answers with `application/json`.
  - `initialize` negotiates `2025-11-25` and earlier versions.
  - Notifications return `202`, and `GET` returns `405`.
  - There's no `Mcp-Session-Id`, so there's no session state to hijack.
  - It validates `Origin` (403 when it's present and not allowed) and `MCP-Protocol-Version`.
- [ ] **Dispatch.** `tools/list` and `tools/call` go to the `McpServer` registry built once from the toolkit, inside the request fiber that already holds `CurrentMember`.
- [ ] **Tool handlers.** Each handler `yield*`s `CurrentMember`, checks `allows` for its `AgentAccess`, and calls the same service method as the endpoint. A tool that would need logic its endpoint doesn't have is a signal to move that logic into the service. Don't copy it.
- [ ] **Errors.** They map to `CallToolResult` `isError` with corrective text. Auth failures stay HTTP 401 and 403 with the E4 challenges, never tool errors.
- [ ] **Observability.**
  - One span `Mcp.callTool` with attributes: `mcp.tool`, `agent.id`, `agent.credential`, `organization.id`, `mcp.protocol_version`.
  - A structured log per call with its outcome and duration.
  - No arguments are logged for write tools.

**You see.** Claude, ChatGPT developer mode and Cursor connect to `https://api.avazal.com/mcp` and complete these tasks: find a thread, draft and send a reply, read and post in a Slack channel, propose meeting times, save a document. The dashboard shows the same results.

**Verify, unit.**

- [ ] Protocol tests: `initialize`, list, call, unknown tool, invalid params, a notification returns 202, GET returns 405, a bad Origin returns 403, an unsupported protocol version.
- [ ] Parity: for each tool, the HTTP endpoint and the MCP call by the same agent return equal decoded results.
- [ ] Scope tests: a tool outside the agent's scopes is `isError` with the missing scope, and leaks no data.

**Verify, live.** On the cloud stack, run the official MCP Inspector CLI through list and call, then Claude through the five tasks. Save transcripts with tokens redacted.

**Verify, perf.**

- [ ] MCP overhead over the equivalent HTTP request: p95 under 50 ms warm.
- [ ] The `tools/list` payload is under 20 KB.
- [ ] Concise responses for `mail_list_threads` with `limit=25` are under 4 KB.

**Review gate.** Video of Claude completing the five tasks.

**Merge.** CI green. Charlie lands.

## Ship the CLI from the same contract (E6)

**Depends on.** E2 or E4.

**Files.**

- [ ] Create the `apps/cli` package, `@avazal/cli` with a binary `avazal`, using `@effect/cli` and `HttpApiClient.make(AvazalApi)`. Commands are generated per group and endpoint from `HttpApi.reflect`, so a new endpoint needs no CLI code.
- [ ] Add `deviceAuthorization` from `better-auth/plugins` to `packages/auth/src/auth.ts` for `avazal login`. Store tokens in the OS keychain. `AVAZAL_API_KEY` is the non-interactive path.

**Build.**

- [ ] Output is JSON by default and `--format table` is optional. Exit codes map 401, 403, 404 and 429.
- [ ] Ship it as a `bun build --compile` binary and an npm package.

**You see.** `avazal login` then `avazal mail threads --q "from:alex"` and `avazal chat post …` work against production.

**Verify.**

- [ ] Unit: command generation covers every non-internal endpoint.
- [ ] Live: login plus the five E2 calls.
- [ ] Perf: cold start under 150 ms.

**Merge.** CI green. Charlie lands.

## Adopt Client ID Metadata Documents (E7)

**Depends on.** E5.

- [ ] Upgrade every `better-auth` and `@better-auth/*` package together to the current 1.7 release, as its own verified PR, and re-run the E2 and E4 suites.
- [ ] Add `@better-auth/cimd`. MCP 2025-11-25 says clients and servers SHOULD support CIMD and MAY fall back to dynamic client registration. Keep DCR on until the clients in E5 all use CIMD.
- [ ] Move token checks to `verifyAccessTokenRequest` and `createResourceServerChallenge` once available, and delete the local challenge helper.

## Appendix A. Prototype evidence

Facts already read from pinned packages. E0 confirms them at runtime.

| Fact | Source | Status |
| --- | --- | --- |
| `@better-auth/api-key@1.6.33` and `@better-auth/oauth-provider@1.6.33` exist, with peer `better-auth ^1.6.33` | `npm view` | Read |
| Core `better-auth/plugins/oidc-provider` is `@deprecated`, "use `@better-auth/oauth-provider`"; core `plugins/mcp` is the older OIDC-based plugin | `.d.mts` in `better-auth@1.6.33` | Read |
| oauth-provider 1.6.33 exports `oauthProvider`, `mcpHandler`, `oauthProviderAuthServerMetadata`, `oauthProviderResourceClient` (`verifyAccessToken`, `getProtectedResourceMetadata`) and `postLogin.consentReferenceId`, but no CIMD | package `dist` | Read |
| `verifyAccessToken(token, { verifyOptions: { audience, issuer }, scopes, jwksUrl, remoteVerify })` | `@better-auth/core/dist/oauth2/verify.d.mts` | Read |
| API key: user- or org-owned (`references`), `permissions` as `Record<string, string[]>`, `metadata`, prefix, per-key rate limit, expiry, `configId`; `enableSessionForAPIKeys` mocks a session without an active org | Better Auth docs | Read |
| `@effect/ai` 0.37.0 `McpServer` has `tools` and `callTool`; `registerToolkit` captures layer context; tool handlers get only `McpServerClient`; latest protocol `2025-06-18` | `@effect/ai/dist` | Read |
| `HttpApiBuilder` endpoint middleware runs inside the route with `HttpRouter.RouteContext` | `@effect/platform` 0.97 `handlerToRoute` | Read |
| Consent reference reaches token claims | E0 | Open |
| Claude, ChatGPT and Cursor connect with DCR against 1.6.33 | E0 | Open |
| Caller `CurrentMember` reaches toolkit handlers through `callTool` | E0 | Open |

## Appendix B. Alternatives rejected

- **A second auth middleware or `enableSessionForAPIKeys`.** A mocked session has no active org and would route through `resolve`, which heals. Fixed-org credentials must use `lookup`. Both [access.md](access.md#agents) and Brain B5 require this.
- **An agents table.** Better Auth already stores keys and consents with ids, owners, scopes, expiry and revocation. A table can come later for identity or persona state (`agent-identities.md`, planned separately) that references `AgentId`.
- **Org-owned API keys.** Better Auth supports them, but an org key has no member, so "never above its member" has no cap and departure doesn't revoke it. User-owned keys with `metadata.organizationId` keep both rules.
- **A separate scope vocabulary.** It would duplicate role logic and drift. Statements in `org-permissions.ts` give one `permits`.
- **`McpServer.layerHttp` as is.** Its context is captured at layer build, so it has no per-request principal, and it serves protocol `2025-06-18` with RPC-managed client state. We keep its registry, tool schemas and annotations, and own about 100 lines of stateless transport instead.
- **`@modelcontextprotocol/sdk`.** It's mature, but it's Zod-based, so every input schema would be redefined next to the Effect Schemas, and it bypasses Effect tracing. It's the fallback if E0's registry check fails.
- **One MCP tool per endpoint (193 tools).** Anthropic's tool guidance favours fewer, consolidated, namespaced tools with concise responses. Code-writing agents and the CLI already reach everything through OpenAPI.
- **Copying the desktop's Slack web session to the server.** The `xoxc` session belongs to the user's browser, and keeping it server-side widens the blast radius of a leak. MCP lists these actions as unsupported. Server OAuth covers sending, editing, reacting and reading.
- **Proxying Gmail or Slack tokens to agents.** That's token passthrough, which the MCP security guidance forbids. Agents only ever hold Avazal tokens.

## Appendix C. Risks and open decisions

| Risk or decision | Mitigation or default |
| --- | --- |
| **Decision:** who can create keys? | `agent: manage`, admins and owners, per access.md. Alternative: any member can create keys capped at their own role. |
| **Decision:** desktop-only Slack actions | Default: unsupported for agents and listed by `whoami`. Alternative: a server-side Slack session, as its own plan. |
| DCR opens a public registration endpoint | Public clients only, PKCE S256 required, consent every time for unknown clients, Better Auth rate limit on `/oauth2/register`; CIMD in E7 |
| Local JWT checks miss revocation until expiry | 10-minute access tokens, rotating refresh tokens, membership `lookup` per request |
| Agent writes look like the user's own in Slack and Gmail | Spans and logs carry `agent.id`. Visible attribution ("via agent") goes in agent-identities.md. |
| Rate limits for OAuth tokens | Better Auth limits keys only. Add `RateLimiter` from `effect` keyed by `agentId` in `Authentication` if E5 traffic needs it. |
| `AgentAccess` default of write for non-GET mislabels an action | Overrides are reviewed against Appendix E, and the guard test prints the full table in CI |
| Better Auth 1.6 → 1.7 changes plugin APIs | E7 is isolated, and E2 and E4 suites are the regression gate |

## Appendix D. Reading list

- MCP authorization, 2025-11-25: protected-resource metadata (RFC 9728), resource indicators (RFC 8707), audience validation, no token passthrough, CIMD SHOULD and DCR MAY. https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization
- MCP transports, 2025-11-25: Streamable HTTP, JSON responses, `202` for notifications, `Origin` validation, optional sessions. https://modelcontextprotocol.io/specification/2025-11-25/basic/transports
- MCP security best practices: confused deputy, token passthrough, session hijacking, scope minimization. https://modelcontextprotocol.io/specification/2025-11-25/basic/security_best_practices
- Better Auth API key and advanced. https://www.better-auth.com/docs/plugins/api-key and https://www.better-auth.com/docs/plugins/api-key/advanced
- Better Auth OAuth 2.1 provider, resource server and MCP. https://www.better-auth.com/docs/plugins/oauth-provider, https://www.better-auth.com/docs/plugins/oauth-provider/resource-server and https://www.better-auth.com/docs/plugins/mcp
- Anthropic, "Writing effective tools for agents": consolidation, namespacing, meaningful context, `response_format`, evals. https://www.anthropic.com/engineering/writing-tools-for-agents
- Anthropic, "Code execution with MCP": present servers as code APIs, 150k → 2k tokens. https://www.anthropic.com/engineering/code-execution-with-mcp
- Cloudflare, "Code Mode": LLMs call a TypeScript API better than raw tools. https://blog.cloudflare.com/code-mode/
- Repository: [access.md](access.md), [access-implementation.md](access-implementation.md), [brain-v1-implementation.md](brain-v1-implementation.md), [company-brain.md](company-brain.md), [agents.md](agents.md), `.agents/skills/effect`.

## Appendix E. Capability parity

| Dashboard area | API today | Agent access after this plan |
| --- | --- | --- |
| Mail read, labels, actions, drafts, AI drafts, compose, send, outbox, attachments | `/v1/mail/*` | HTTP and MCP; search and cursor added in E3 |
| Mail and chat events | SSE plus `…/events/list?after=` | HTTP polling, `avazal_events_list` |
| Chat read, write, channels, people, saved, lists and tasks, files | `/v1/chat/*` | HTTP; MCP for read, post, edit, react |
| Calendar and scheduling | `/v1/calendar/*`, `/v1/scheduling/*` | HTTP and MCP |
| Documents | `/v1/documents/*` | HTTP and MCP |
| Contacts | `/v1/contacts/*` | HTTP and MCP |
| Search and refs | `/v1/refs/*` | HTTP and `avazal_search`, filtered to the scopes held |
| Org settings, billing, sending health, change requests | `/v1/org/*`, `/v1/billing/*`, … | HTTP when the role and scope permit |
| Members, invites, roles, sessions, account linking | Better Auth `/api/auth/*` | Dashboard only, `UNDELEGABLE` |
| Connecting Gmail or Slack | Browser OAuth | Dashboard only, by nature |
| API keys and connected apps | `/v1/agents/*` from E2 | Dashboard only, `"internal"` |
| Slack mute, follow, saved and draft sync, list views, typing, history import | Desktop IPC only | Unsupported, listed by `whoami` (Appendix C) |
| Webhooks, image proxy, realtime heartbeat, desktop import, dev routes | `/webhooks/*`, `/v1/...` | Never: `"internal"` and `OpenApi.Exclude` |
