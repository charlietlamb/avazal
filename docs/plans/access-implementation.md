# Access implementation

Build plan for docs/plans/access.md.

## Every agent prompt includes

- Read docs/plans/access.md first.
- Then read skills: effect, effect-composition, effect-service-design, code-standards, repo-hygiene, repo-map.
- Codebase conventions win over skills: Context.Tag + Layer.effect, Schema.TaggedError without status, Effect.fn spans.
- Canonical files: packages/mail/src/services/outbox/outbox.ts, packages/schema/src/organization.ts, apps/server/src/routes/mail/outbox-errors.ts, apps/server/tests/auth/organization.integration.test.ts.
- No // comments, no any, no casts except the single policyFor cast, explicit types, subpath exports, no barrels, bun + bun:test.
- Done only when bun run lint, bun run typecheck, bun run knip, bun test for touched packages and bun run test:integration (if DB touched) pass.
- Commit only own paths (git add -N new files, git commit -- <paths>), plain message, no attribution trailers, never --no-verify, no push, never commit .infisical.yaml/.openlogs/.env*.
- Report files changed, test output, open items.

## Review between steps

- Diff vs access.md.
- /code-review medium.
- knip clean.
- Leak regression tests fail when fix reverted.

## Build plan

One poteto agent per step, run in order on `desktop`. Each must pass lint, typecheck, knip and tests, commits only its own paths, and doesn't push. Every step gets a medium `/code-review` before the next starts.

### A0.1

- Scope: Principal schema, moving `Session`, `CurrentSession` and `Authentication` into `principal.ts`, plus the `columns.ts` move
- Done when: All 76 importers re-pointed. A type test confirms `Member` can be used as an `Owner`.

### A0.2

- Scope: `Membership.lookup` and `resolve` return `Member`. Ensure moves into `Authentication`. Fixtures return `Member`.
- Done when: Authentication integration tests pass for a member, a missing org, a heal, and a guest who gets no workspace

### A0.3

- Scope: Org permissions with Better Auth `ac` and `roles`, the client, plugin options, membership hooks and plugin, `member_departures`
- Done when: Role matrix and hierarchy tests. HTTP tests: admin invites, member can't, nobody edits themselves, leave cleans up, no auto-rejoin, 409 on accepting when already a member.

### A0.4

- Scope: Leak fixes for billing, sending health, user-only queries, and `sessionCheck`
- Done when: One regression test per leak. Each one fails when its fix is reverted.

### A1.1

- Scope: Shared schemas, errors, `accessCases` spread into every mapper
- Done when: The duplicated not-found helpers are gone. knip is clean.

### A1.2

- Scope: `Access` core with fake policies
- Done when: Unit tests: highest of native and grants, agent cap, guest, `NotVisible` vs `NotPermitted`

### A1.3

- Scope: Mail and calendar policies, mail SSE audience
- Done when: Existing suites pass. The old helpers are deleted. SSE leak regression test.

### A1.4

- Scope: Chat policy, cached chat audience
- Done when: Chat suites pass. Chat-event leak regression test.

### A1.5

- Scope: Contacts policy, `access-live.ts` wiring
- Done when: Full integration and e2e suites pass

### A2.1

- Scope: Grants and events tables, `GrantTarget`, `Grants`, share and edit-card jobs. Runs after the encryption merge.
- Done when: Grant, upsert, revoke, cascade and disconnect tests

### A2.2

- Scope: `AccessApi`, `levels`, `SharedChanged`, rate limits
- Done when: Two-member HTTP flow: share, open, leave the channel, revoke

### A2.3

- Scope: Share dialog from Paper L3/L4 (dev route first), panel access line
- Done when: e2e spec plus a live check in the avazal.slack.com sandbox

### A3.1

- Scope: Live channel rosters, `is_external`
- Done when: Rosters stay correct through join and leave events

### A3.2

- Scope: `PrincipalAuthentication`, `SharedApi`, L5 note
- Done when: A guest opens and replies through a channel share, loses access on leaving the channel, and is rejected on every org route

### A4

- Scope: `AccessLog`, panel history, one-year retention job
- Done when: Events written for grant, revoke and first open

### A5

Superseded by [agent-access.md](agent-access.md) E1 and E2.

- Scope: API keys, `agentFromKey`, `agent: manage` endpoint
- Done when: Agent capped by its member and scopes. Key stops working when its owner leaves.
