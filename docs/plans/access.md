# Avazal access model

Draft 3, 2026-10-25. Source of truth for the access work. Mirrors https://claude.ai/artifact/AMNq2FbkJWk1NiuKEEjgPg.

One way to answer "who is asking, what can they do in the org, and which objects can they see". It's built on Better Auth's organization plugin and follows the repo's Effect conventions. It covers today's ~64 inline checks, eight leaks, Share to Slack, Slack Connect guests and BYO agents.

Checked against the installed versions: effect 3.22.3, better-auth 1.6.33, drizzle-orm 0.45.2. Canonical files it copies: `outbox.ts` (service), `organization.ts` (schema), `outbox-errors.ts` (error mapping), `organization.integration.test.ts` (tests).

### Layer 1 · Org permissions

Role based: owner, admin, member. One Better Auth `ac` table, used by Better Auth's own endpoints, by our server and by the web app.

`Access.permit(member, { billing: ["read"] })`

### Layer 2 · Object access

Native access comes from the provider (owning the mailbox, being in the Slack conversation). Grants can only add to it. Each domain owns a policy; `Access` composes them.

`access.where(member, "MailThread", thread.id)`

## Rules

1. **Deny by default.** Object access goes through `Access`, and org actions go through `Access.permit`. Nothing else decides.
2. **Don't leak existence.** If you can't view an object you get the same 404 as for a missing row. A 403 only happens when you can see the object but can't do the action.
3. **Correctness lives in predicates. Hooks and jobs only clean up.** Every native predicate joins a live `member` row and a live source account. A missed hook can't leave access open.
4. **Grants only add.** Revoking a grant never removes native access.
5. **The caller isn't the data scope.** Repositories keep taking the plain `Owner` shape. Only authorization entry points take a principal.
6. **One source per concept.** One role table (Better Auth's), one level order (the literal order), one ref↔row transform, one error mapper.
7. **Policy lives next to its data.** Domains implement `ObjectPolicy`. The registry is a mapped type, so a missing kind fails typecheck.
8. **Reads, lists and SSE use the same predicate.** Reads put `where` in their own select. There's no load-then-check step.
9. **Crypto scope is the outer limit.** When a source's key is destroyed, everything shared from it becomes unreachable, and its Slack cards are updated to say so.

## Principal

This replaces `Session`, which today is a plain `{ userId, organizationId }` in `schema/mail.ts`. There are 325 annotations across 76 files. They all keep compiling, because `Session` stays as an alias of the plain `Owner` shape and every principal is a superset of it.

`packages/schema/src/principal.ts`

```ts
const AuthId = <B extends string>(brand: B) => Schema.NonEmptyTrimmedString.pipe(Schema.brand(brand));
export const UserId = AuthId("UserId");
export type UserId = typeof UserId.Type;
export const OrganizationId = AuthId("OrganizationId");
export type OrganizationId = typeof OrganizationId.Type;
export const MemberId = AuthId("MemberId");
export type MemberId = typeof MemberId.Type;

export const Owner = Schema.Struct({ organizationId: Schema.String, userId: Schema.String });
export type Owner = typeof Owner.Type;
export type Session = Owner;

const memberFields = { userId: UserId, organizationId: OrganizationId, memberId: MemberId, role: OrganizationRole };
export const Member = Schema.TaggedStruct("Member", memberFields);
export const Agent = Schema.TaggedStruct("Agent", { ...memberFields, agentId: AgentId, scopes: Schema.Array(AgentScope) });
export const Guest = Schema.TaggedStruct("Guest", { userId: UserId, identities: Schema.NonEmptyArray(ChatIdentity) });

export const OrgPrincipal = Schema.Union(Member, Agent);
export type OrgPrincipal = typeof OrgPrincipal.Type;
export const Principal = Schema.Union(Member, Agent, Guest);
export type Principal = typeof Principal.Type;

export class CurrentMember extends Context.Tag("@avazal/schema/CurrentMember")<CurrentMember, OrgPrincipal>() {}
export class CurrentPrincipal extends Context.Tag("@avazal/schema/CurrentPrincipal")<CurrentPrincipal, Principal>() {}

export class Authentication extends HttpApiMiddleware.Tag<Authentication>()("Authentication", {
  failure: Schema.Union(HttpApiError.Unauthorized, NoOrganization),
  provides: CurrentMember,
}) {}

export class PrincipalAuthentication extends HttpApiMiddleware.Tag<PrincipalAuthentication>()("PrincipalAuthentication", {
  failure: HttpApiError.Unauthorized,
  provides: CurrentPrincipal,
}) {}
```

| Kind | Who | Reaches |
|---|---|---|
| `Member` | A signed-in user with a live `member` row in the active org | Native access plus grants in that org. Org permissions come from their role. |
| `Agent` | A user-owned API key, resolved inside the same `Authentication` | The lower of its member's level and the key's scopes. It can never exceed its member. |
| `Guest` | A signed-in user who isn't a member of the object's org (a Slack Connect partner) | Only `Conversation` grants, matched through the channel roster, and only on `SharedApi`. It has no `organizationId`, so org services reject it at typecheck. |

- Ids are plain brands, not `TemplateLiteral`: Better Auth ids have no prefix, and the fixtures use three different formats.
- Background jobs keep building an `Owner` from a row. That's a data scope, not a principal.
- `SharedApi` accepts members too, because a teammate who clicks the card hits the same route. A user resolves as a `Member` when they belong to the grant's org, and as a `Guest` otherwise.

## Org permissions

This extends Better Auth's own statements and roles instead of re-typing them. Its endpoints check `member:update|delete`, `invitation:create|cancel` and `organization:update|delete`, so spreading the defaults keeps them working and in sync on upgrade. `packages/schema` gains a `better-auth` dependency. The module only imports `createAccessControl` and an error class, and web and server already depend on Better Auth.

`packages/schema/src/access/org-permissions.ts`

```ts
import { createAccessControl, type RoleAuthorizeRequest } from "better-auth/plugins/access";
import { adminAc, defaultStatements, memberAc } from "better-auth/plugins/organization/access";

export const OrganizationRole = Schema.Literal("owner", "admin", "member");
export type OrganizationRole = typeof OrganizationRole.Type;

export const statements = {
  ...defaultStatements,
  billing: ["read", "manage"],
  sendingDomain: ["manage"],
  connection: ["connect", "disconnect"],
  share: ["shareOrgWide", "revokeAny"],
  agent: ["manage"],
  audit: ["read"],
} as const;

export const ac = createAccessControl(statements);
export type OrgPermission = RoleAuthorizeRequest<typeof statements>;

export const roles = {
  member: ac.newRole({ ...memberAc.statements, share: ["shareOrgWide"] }),
  admin: ac.newRole({
    ...adminAc.statements,
    billing: ["read"],
    sendingDomain: ["manage"],
    connection: ["connect", "disconnect"],
    share: ["shareOrgWide", "revokeAny"],
    agent: ["manage"],
    audit: ["read"],
  }),
  owner: ac.newRole(statements),
} as const satisfies Record<OrganizationRole, unknown>;

export const permits = (role: OrganizationRole, wanted: OrgPermission): boolean =>
  roles[role].authorize(wanted).success;

export const parseOrganizationRole = (stored: string): OrganizationRole => /* moved as is: strongest of BA's comma-joined roles */
```

| Permission | member | admin | owner |
|---|---|---|---|
| `organization: update` | · | ✓ | ✓ |
| `organization: delete` | · | · | ✓ (deletion off for now) |
| `member: update \| delete`, `invitation: create \| cancel` | · | ✓ | ✓ |
| `billing: read` | · | ✓ | ✓ |
| `billing: manage` | · | · | ✓ |
| `sendingDomain: manage`, `connection: *`, `agent: manage`, `audit: read` | · | ✓ | ✓ |
| `share: shareOrgWide` | ✓ | ✓ | ✓ |
| `share: revokeAny` | · | ✓ | ✓ |

- **One check function.** `permits` is the only check. It's used by the server (`Access.permit`), the web app (button gating) and Better Auth (same `roles`). The hand-written `allows` is gone; it also returned true for an empty request, where `authorize` refuses.
- **Tests.** A role matrix snapshot, plus a hierarchy test: owner authorizes admin's statements, and admin authorizes member's. That keeps `parseOrganizationRole` equivalent to Better Auth's any-role check.
- **Deleted.** `canManageOrganization`. Org settings now check `permits(role, { organization: ["update"] })`.
- **Not used.** Better Auth's `hasPermission` per request: it re-reads the member and grows an unbounded module-level map.

## Better Auth config

`packages/auth/src/auth.ts (organization plugin)`

```ts
organization({
  ac,
  roles,
  allowUserToCreateOrganization: false,
  disableOrganizationDeletion: true,
  membershipLimit: MEMBERSHIP_LIMIT,
  requireEmailVerificationOnInvitation: true,
  cancelPendingInvitationsOnReInvite: true,
  schema: { organization: { additionalFields: { autoJoinDomain } } },
  sendInvitationEmail,
  organizationHooks: membershipHooks,
}),
```

`apps/web/src/lib/auth/auth-client.ts`

```ts
organizationClient({ ac, roles }),
```

| Option | Why |
|---|---|
| `allowUserToCreateOrganization: false` | Orgs are only created by our ensure flow, which runs server-side as a system call. Nobody creates them from the client. |
| `disableOrganizationDeletion: true` | Stays on until there's a deletion flow that destroys the org's encryption keys. That also removes the hook-less `deleteMany` path for members. |
| `membershipLimit` | The default of 100 would make the 101st auto-join throw inside session creation and break sign-in. Set it explicitly. |
| `requireEmailVerificationOnInvitation: true` | Any member can list invitation ids, and password sign-up doesn't verify email. Without this, a member could register an invitee's address and accept an admin invite. |
| `cancelPendingInvitationsOnReInvite: true` | Re-inviting replaces the old invite instead of erroring. |
| no `cookieCache`, no `customSession` | Role is read from `member` on every request through a unique index. It's never stale after a demotion, and `updateMemberRole` doesn't touch sessions. |

## Membership lifecycle

One service resolves the member, and one pair of handlers reacts to joins and departures, whichever path they came through.

`packages/auth/src/membership/membership.ts`

```ts
export interface MembershipShape {
  readonly lookup: (userId: UserId, organizationId: OrganizationId) => Effect.Effect<Option.Option<Member>>;
  readonly resolve: (userId: UserId, active: Option.Option<OrganizationId>) => Effect.Effect<Option.Option<Member>>;
}
export class Membership extends Context.Tag("@avazal/auth/Membership")<Membership, MembershipShape>() {}
```

- **`lookup`** is a pure read: the live member row with its role. `sessionCheck` uses it to end SSE streams for removed members and for a switch to another org.
- **`resolve`** is `lookup`, falling back to today's heal path: last active org, then first membership, then auto-join, then create. Better Auth's `createOrganization` and `addMember` already return the member, so this needs no extra query.
- **Ensure runs on first use, not at session creation.** It moves out of `session.create.before` and into `Authentication`, so a Slack Connect guest who signs in to open a card doesn't get an empty workspace.

`packages/auth/src/membership/membership-hooks.ts`

```ts
const refuseSelf = async (target: { readonly userId: string }) => {
  const { context } = await getCurrentAuthContext();
  if (context.session?.user.id === target.userId) {
    throw new APIError("FORBIDDEN", { code: "SELF_MEMBERSHIP_EDIT", message: "You can't change your own membership" });
  }
};

export const membershipHooks = (lifecycle: MemberLifecycle) => ({
  beforeUpdateMemberRole: ({ member }) => refuseSelf(member),
  beforeRemoveMember: ({ member }) => refuseSelf(member),
  beforeAcceptInvitation: ({ invitation, user }) => lifecycle.refuseExisting(invitation, user),
  afterAddMember: ({ member }) => lifecycle.joined(member),
  afterAcceptInvitation: ({ member }) => lifecycle.joined(member),
  afterRemoveMember: ({ member }) => lifecycle.gone(member),
}) satisfies OrganizationOptions["organizationHooks"];
```

`packages/auth/src/membership/membership-plugin.ts (leave has no org hook)`

```ts
hooks: { after: [{
  matcher: (ctx) => ctx.path === "/organization/leave",
  handler: createAuthMiddleware(async (ctx) =>
    Option.match(Schema.decodeUnknownOption(LeftMember)(ctx.context.returned), {
      onNone: () => Promise.resolve(),
      onSome: lifecycle.gone,
    })),
}] }
```

| Event | Better Auth path | Handler |
|---|---|---|
| Joined | `afterAddMember` (auto-join, ensure) and `afterAcceptInvitation`. Accepting an invite fires no add hook. | `joined`: clears any departure record |
| Gone | `afterRemoveMember`, plus an after hook on `/organization/leave` | `gone`: writes a `member_departures` row, deactivates the member's mail and chat accounts, queues revocation of the grants they made and an update of their cards |
| Self edit | `beforeUpdateMemberRole`, `beforeRemoveMember` | Refused. Better Auth already guards owners and the last owner. |
| Accept when already a member | `beforeAcceptInvitation` | Marks the invite accepted and returns a 409, instead of a 500 from the unique index |
| Auto-rejoin after removal | `ensure-membership` | The domain auto-join skips users with a departure record. Only an invite brings them back. |

These handlers only clean up. Access is already closed the moment the `member` row disappears, because every predicate joins it.

## Object access

### Refs

A ref is the object's own globally unique id. Chat messages and files take their access from their conversation.

`packages/schema/src/access/object-ref.ts`

```ts
const ref = <K extends string, I extends Schema.Schema.Any>(kind: K, id: I) => Schema.TaggedStruct(kind, { id });

export const ShareableRef = Schema.Union(ref("MailThread", MailThreadId), ref("Contact", ContactId), ref("CalendarEvent", CalendarEventId));
export type ShareableRef = typeof ShareableRef.Type;
export const GuardedRef = Schema.Union(ShareableRef, ref("ChatConversation", ConversationId));
export type GuardedRef = typeof GuardedRef.Type;
export type GuardedKind = GuardedRef["_tag"];

export const Grantee = Schema.Union(
  Schema.TaggedStruct("Person", { userId: UserId }),
  Schema.TaggedStruct("Conversation", { conversationId: ConversationId }),
  Schema.TaggedStruct("Organization", {}),
);
export type Grantee = typeof Grantee.Type;
```

### Levels

The order of the literals is the ranking. There's no second table.

`packages/schema/src/access/level.ts`

```ts
export const Level = Schema.Literal("view", "reply", "manage");
export type Level = typeof Level.Type;
export const LevelOrder = Order.mapInput(Order.number, (level: Level) => Level.literals.indexOf(level));
export const atLeast = Order.greaterThanOrEqualTo(LevelOrder);
export const highest = Order.max(LevelOrder);
export const lowest = Order.min(LevelOrder);

export const actionLevel = {
  MailThread: { read: "view", reply: "reply", share: "manage" },
  ChatConversation: { read: "view", post: "reply" },
  Contact: { read: "view", edit: "manage", share: "manage" },
  CalendarEvent: { read: "view", share: "manage" },
} as const satisfies { readonly [K in GuardedKind]: Record<string, Level> };
export type ActionOf<K extends GuardedKind> = keyof (typeof actionLevel)[K];
```

### Policy

Each policy gives three correlated expressions. `live` is shared by native access and grants: an object whose source account is gone, or whose owner left, is unreachable either way. `organization` is the object's org. The core, not the policy, ANDs every native branch with `organization(id) = member.organizationId` and a live `member` row for the principal (`memberId`, org and user), in the same query, so no policy can grant native access across orgs or to a removed member. The crypto scope (`Located.scope`) is deferred until decryption goes through `Access`.

`packages/access/src/policy.ts`

```ts
export interface ObjectPolicy<K extends GuardedKind> {
  readonly live: (id: SQLWrapper) => SQL;
  readonly native: (member: Member, id: SQLWrapper) => NativeLevels;
  readonly organization: (id: SQLWrapper) => SQL;
}
export type Policies = { readonly [K in GuardedKind]: ObjectPolicy<K> };
export class ObjectPolicies extends Context.Tag("@avazal/access/ObjectPolicies")<ObjectPolicies, Policies>() {}
```

`packages/mail/src/access/mail-thread-policy.ts`

```ts
export const mailThreadPolicy = Effect.gen(function* () {
  const db = yield* Database;
  const account = (id: AnyPgColumn) => db.select({ one: sql`1` }).from(mailThread)
    .innerJoin(mailAccount, eq(mailAccount.id, mailThread.accountId))
    .innerJoin(member, and(eq(member.userId, mailAccount.userId), eq(member.organizationId, mailAccount.organizationId)));
  return {
    live: (id) => exists(account(id).where(and(eq(mailThread.id, id), liveAccount))),
    native: (p, id) => exists(account(id).where(and(eq(mailThread.id, id), liveAccount, ownedBy(p)))),
    organization: (id) => sql`(select ${mailThread.organizationId} from ${mailThread} where ${mailThread.id} = ${id})`,
  } satisfies ObjectPolicy<"MailThread">;
});
```

| Kind | Native | Replaces |
|---|---|---|
| `MailThread` | `manage`: owner of a live account, still a member | `viewerAccountIds`, mail `ownedBy` |
| `ChatConversation` | `reply` with an active account and `left_at is null`. `view` for a public channel you haven't joined. | `viewerOf`, `viewerIn`, chat `ownedBy`, `visibleFile` |
| `Contact` | `manage` for the owner. Contacts stay per user. | contacts `ownedBy` |
| `CalendarEvent` | `manage` for the owner of a live account. Attendees see their own synced copy. | calendar `viewerAccountIds` |

### Services

Three services, one job each. They're built like `Outbox`: `Context.Tag`, `make`, `Layer.effect`, and `Effect.fn("Name.method")` with an `annotateLogs({ organizationId })` callback.

`packages/access/src/access.ts`

```ts
export interface AccessShape {
  readonly where: <K extends GuardedKind>(principal: OrgPrincipal, kind: K, id: AnyPgColumn) => SQL;
  readonly level: (principal: Principal, ref: GuardedRef) => Effect.Effect<Option.Option<Level>>;
  readonly levels: <K extends GuardedKind>(principal: Principal, kind: K, ids: ReadonlyArray<IdOf<K>>) => Effect.Effect<ReadonlyMap<IdOf<K>, Level>>;
  readonly require: <R extends GuardedRef>(principal: Principal, action: ActionOf<R["_tag"]>, ref: R) => Effect.Effect<Level, NotVisible | NotPermitted>;
  readonly permit: (member: OrgPrincipal, wanted: OrgPermission) => Effect.Effect<void, NotPermitted>;
}
export class Access extends Context.Tag("@avazal/access/Access")<Access, AccessShape>() {}

export interface GrantsShape {
  readonly share: (member: OrgPrincipal, ref: ShareableRef, to: Grantee, card: CardTarget) => Effect.Effect<GrantId, NotVisible | NotPermitted | InvalidGrantee>;
  readonly revoke: (member: OrgPrincipal, grantId: GrantId) => Effect.Effect<void, NotPermitted | GrantNotFound>;
  readonly list: (member: OrgPrincipal, ref: ShareableRef) => Effect.Effect<ReadonlyArray<Grant>, NotVisible>;
}
export class Grants extends Context.Tag("@avazal/access/Grants")<Grants, GrantsShape>() {}
```

`packages/access/src/access.ts (inside make)`

```ts
const where = <K extends GuardedKind>(principal: OrgPrincipal, kind: K, id: AnyPgColumn) => {
  const policy = policyFor(policies, kind);
  return or(policy.native(principal, id), and(policy.live(id), grants.match(principal, kind, id)));
};

const require = Effect.fn("Access.require")(
  function* <R extends GuardedRef>(principal: Principal, action: ActionOf<R["_tag"]>, ref: R) {
    const level = yield* level(principal, ref).pipe(Effect.flatten, Effect.orElseFail(() => new NotVisible({ kind: ref._tag })));
    return atLeast(level, required(ref._tag, action)) ? level : yield* new NotPermitted();
  },
  (effect, principal) => Effect.annotateLogs(effect, logScope(principal)),
);

const permit = Effect.fn("Access.permit")(
  function* (member: OrgPrincipal, wanted: OrgPermission) {
    if (!permits(member.role, wanted)) { return yield* new NotPermitted(); }
  },
  (effect, member) => Effect.annotateLogs(effect, { organizationId: member.organizationId }),
);
```

How `level` is resolved, in one query:

1. Native access applies only when `organization(id)` is the principal's org and its `member` row is live. Otherwise only grants can apply. That's always the case for a guest.
2. One select works out the native level and the highest matching live grant in one go: `Person` matches the same user, `Organization` any live member, and `Conversation` a live chat membership or, for a guest, a roster entry.
3. An agent is then capped: `lowest(level, scopeCap(scopes, kind))`.

Lists and single reads put `where` in their own select. Detail payloads carry `access: { level, canShare }`, and lists get it from `levels` in one batched call.

## Grants table

Objects and grantees get typed nullable foreign keys, so deletes cascade, plus an exactly-one check. Deleting a thread, contact, event, user, conversation or org cleans up its grants with no hooks. A single Schema transform maps a row to and from `ShareableRef` + `Grantee`.

`packages/db/src/schema/access/grants.ts`

```ts
export const accessGrant = pgTable("access_grants", {
  id: text("id").primaryKey(),
  organizationId: text("organization_id").notNull().references(() => organization.id, { onDelete: "cascade" }),
  mailThreadId: text("mail_thread_id"),
  contactId: text("contact_id"),
  calendarEventId: text("calendar_event_id"),
  granteeUserId: text("grantee_user_id").references(() => user.id, { onDelete: "cascade" }),
  granteeConversationId: text("grantee_conversation_id").references(() => chatConversation.id, { onDelete: "cascade" }),
  level: text("level").notNull(),
  grantedBy: text("granted_by").references(() => user.id, { onDelete: "set null" }),
  cardWorkspaceId: text("card_workspace_id"),
  cardChannelId: text("card_channel_id"),
  cardTs: text("card_ts"),
  createdAt: instant("created_at").notNull(),
  revokedAt: instant("revoked_at"),
}, (t) => [
  sameTenant("access_grants_thread_fk", [t.mailThreadId, t.organizationId], [mailThread.id, mailThread.organizationId]),
  sameTenant("access_grants_contact_fk", [t.contactId, t.organizationId], [contact.id, contact.organizationId]),
  sameTenant("access_grants_event_fk", [t.calendarEventId, t.organizationId], [calendarEvent.id, calendarEvent.organizationId]),
  check("access_grants_one_object", sql`num_nonnulls(${t.mailThreadId}, ${t.contactId}, ${t.calendarEventId}) = 1`),
  check("access_grants_one_grantee", sql`num_nonnulls(${t.granteeUserId}, ${t.granteeConversationId}) <= 1`),
  oneOf("access_grants_level_check", t.level, Level.literals),
  uniqueIndex("access_grants_live_idx")
    .on(sql`coalesce(${t.mailThreadId}, ${t.contactId}, ${t.calendarEventId})`, sql`coalesce(${t.granteeUserId}, ${t.granteeConversationId}, '')`)
    .where(sql`${t.revokedAt} is null`),
  index("access_grants_user_idx").on(t.granteeUserId).where(sql`${t.revokedAt} is null`),
  index("access_grants_conversation_idx").on(t.granteeConversationId).where(sql`${t.revokedAt} is null`),
]);
```

`packages/access/src/repositories/grant-row.ts`

```ts
export const GrantTarget = Schema.transform(
  Schema.Struct({ mailThreadId: Nullable, contactId: Nullable, calendarEventId: Nullable, granteeUserId: Nullable, granteeConversationId: Nullable }),
  Schema.Struct({ ref: ShareableRef, to: Grantee }),
  { strict: true, decode: fromColumns, encode: toColumns },
);
```

- **No kind columns.** The kind is whichever object column is set, and the exactly-one check guarantees there's just one.
- **Org-wide grants** leave both grantee columns empty. The org is `organization_id`.
- **Re-sharing** upserts the level with `onConflictDoUpdate({ target, targetWhere: sql`revoked_at is null` })`.
- **Revoking** sets `revoked_at`, so the history stays. Grant rows aren't encrypted: they only hold ids and enum values.
- **Columns move.** `organizationId()`, `instant`, `sameTenant` and `oneOf` move into `packages/db/src/schema/columns.ts` first, and every schema file imports from there.
- **`access_events`** is append-only: `organization_id` (cascade), `actor_user_id` (set null), `actor_agent_id`, `action`, one kind-prefixed `object_id` with no foreign key so history outlives the object and new kinds need no migration, `grant_id` with no foreign key, and `at`. Rows are kept for one year.

## Share flow

- 1 · request — **POST /v1/access/grants** — The share dialog. `require(member, "share", ref)` plus a check that the grantee is valid.

- 2 · transaction — **Grant + job** — Upserts the grant and queues `PostShareCard { grantId }` in the same transaction.

- 3 · worker — **Post card** — `grantId` is the idempotency key, so a retry never posts twice. The card's ref is saved on the grant.

- 4 · signal — **SharedChanged** — Goes to everyone the grantee covers. Their cached visible sets are refreshed.

- **Grantee validation** (`InvalidGrantee`): a `Person` must be a live member of the org, and a `Conversation` must be in one of the org's chat workspaces.
- **Revoking** queues `EditShareCard { grantId }`, which changes the card to "Access removed". Disconnecting a source, or a member leaving, queues the same job for every card involved.
- **The card links** to `/shared/:grantId`, which always needs sign-in. The id alone grants nothing. On desktop, the link opens through the deep-link handler.
- **The snippet** is on by default and shown in the dialog preview. The dialog says plainly that it's posted to Slack, outside Avazal's encryption.
- **Rate limits** come from an Effect `RateLimiter` per member for share and revoke, a cap on live grants per object, and Slack posting through the existing chat write queue.

## HTTP, errors, SSE

`packages/access/src/domain/errors.ts`

```ts
export class NotVisible extends Schema.TaggedError<NotVisible>()("NotVisible", { kind: GuardedKindSchema }) {}
export class NotPermitted extends Schema.TaggedError<NotPermitted>()("NotPermitted", {}) {}
export class GrantNotFound extends Schema.TaggedError<GrantNotFound>()("GrantNotFound", { grantId: GrantId }) {}
export class InvalidGrantee extends Schema.TaggedError<InvalidGrantee>()("InvalidGrantee", {}) {}
```

`apps/server/src/http/access-cases.ts (the one mapping, spread into every mapper)`

```ts
export const notFound = () => Effect.fail(new HttpApiError.NotFound());
export const forbidden = () => Effect.fail(new HttpApiError.Forbidden());
export const badRequest = () => Effect.fail(new HttpApiError.BadRequest());
export const accessCases = { NotVisible: notFound, GrantNotFound: notFound, NotPermitted: forbidden, InvalidGrantee: badRequest } as const;

// outbox-errors.ts
Match.tagsExhaustive({ ...accessCases, OutboxNotFound: notFound, AlreadySent: conflict })
```

| Group | Middleware | Endpoints |
|---|---|---|
| `AccessApi` | `Authentication` | `POST /v1/access/grants`, `DELETE /v1/access/grants/:id`, `GET /v1/access/grants?kind=&id=` |
| `SharedApi` | `PrincipalAuthentication` | `GET /v1/shared/:grantId`, `POST /v1/shared/:grantId/reply`, attachment downloads through the grant |
| everything else | `Authentication` | Unchanged contracts. Groups that guard writes add `.addError(HttpApiError.Forbidden)`. |

- **One audience per stream.** Each stream builds one cached audience: `Effect.cachedInvalidateWithTTL`, refreshed on `Resync`, `SharedChanged` and membership changes.
- **Mail streams** only carry the member's own live accounts. A thread grant never exposes another mailbox's change stream.
- **Chat streams** use the same cached viewer set, so there's no query per signal.
- **`sessionCheck`** runs `Membership.lookup(userId, stream.organizationId)`. Removing a member or switching org ends the stream.

## Agents

Better Auth only builds a session for user-owned API keys, and that session has no active org. So agents use user-owned keys, resolved inside the existing `Authentication`. There's no second middleware and no mocked session.

`apps/server/src/routes/authentication.ts`

```ts
const fromHeaders = Effect.fn("Authentication.fromHeaders")(function* (headers: Headers) {
  return yield* Option.match(Option.fromNullable(headers.get("x-api-key")), {
    onNone: () => memberFromCookie(headers),
    onSome: (key) => agentFromKey(key),
  });
});
```

- **Creating keys** goes through our own endpoint, gated by `agent: manage`. The key is created with `apiKey({ enableMetadata: true, defaultPrefix: "avz_", rateLimit: {...} })`, and its metadata holds `organizationId`.
- **Scopes** live in the key's server-side `permissions`. `AgentId` is the key id, so there's no agents table until agents need more state.
- **Resolving a key:** `verifyApiKey`, then `Membership.lookup(referenceId, metadata.organizationId)`, then `Agent.make`. A key whose owner has left stops working immediately.
- **Brain documents** join later as a guarded kind. One is visible only when every source it cites passes `where`, which includes grants: `not exists (citation c where not where(c.kind, c.id))`.

## File layout

```ts
packages/schema/src/ids/prefixes.ts                       + grt, aev
packages/schema/src/principal.ts                   ids, Owner, Session, Member, Agent, Guest, tags, both middlewares
packages/schema/src/mail-ids.ts                    MailAccountId (moved), MailThreadId, CalendarEventId
packages/schema/src/access/org-permissions.ts      OrganizationRole, statements, ac, roles, permits, parseOrganizationRole
packages/schema/src/access/object-ref.ts           ShareableRef, GuardedRef, Grantee
packages/schema/src/access/level.ts                Level, LevelOrder, atLeast, highest, lowest, actionLevel
packages/schema/src/access-api.ts                  AccessApi, SharedApi
packages/auth/src/membership/membership.ts                    Membership (lookup, resolve)
packages/auth/src/membership/membership-hooks.ts              refuseSelf, membershipHooks
packages/auth/src/membership/membership-plugin.ts             leave after-hook
packages/auth/src/membership/member-lifecycle.ts              MemberLifecycle (joined, gone, refuseExisting)
packages/access/src/domain/errors.ts               NotVisible, NotPermitted, GrantNotFound, InvalidGrantee
packages/access/src/policy.ts                      ObjectPolicy, Policies, ObjectPolicies, policyFor
packages/access/src/access.ts                      Access
packages/access/src/grants.ts                      Grants
packages/access/src/access-log.ts                  AccessLog
packages/access/src/repositories/grant-row.ts      GrantTarget transform
packages/db/src/schema/columns.ts                  organizationId, instant, sameTenant, oneOf (moved)
packages/db/src/schema/access/{grants,events}.ts
packages/db/src/schema/auth/member-departures.ts
packages/<domain>/src/access/*-policy.ts
apps/server/src/access-live.ts                     ObjectPoliciesLive = Effect.all({...}), AccessLive, GrantsLive
apps/server/src/http/access-cases.ts
```

`access` depends only on `schema` and `db`. Domain packages import only `@avazal/access/policy`. The server puts it all together.

## Gaps closed

| Gap | Fix | Phase |
|---|---|---|
| Mail SSE goes to the whole org | Audience is the member's own live accounts | `A1` |
| Any member can read billing | `permit(member, { billing: ["read"] })` | `A0` |
| Sending health editable by any mailbox owner | `sendingDomain: manage` | `A0` |
| User-only queries ignore the org | Add `organizationId` to the `Owner`-scoped queries | `A0` |
| Chat events keep flowing after you leave | Chat policy checks `left_at` and `status` | `A1` |
| Removed member keeps access | Predicates join a live `member` row. `gone` cleans up. | `A0` |
| A departed member auto-rejoins by email domain | `member_departures` excluded from auto-join | `A0` |
| SSE never notices removal | `sessionCheck` uses `lookup`, which doesn't heal | `A0` |
| Member rules enforced only in the browser | Better Auth `roles` plus `refuseSelf` in org hooks | `A0` |
| Hijacking an invitation by registering its email | `requireEmailVerificationOnInvitation` | `A0` |
| The 101st member breaks sign-in | Explicit `membershipLimit` | `A0` |
| Accepting an invite when already a member gives a 500 | `beforeAcceptInvitation` returns 409 | `A0` |
| Guest sign-in creates an empty workspace | Ensure moves from session creation into `Authentication` | `A0` |
| Draft attachments checked by org only | Upload grant on `feat/encryption`. Shared attachments only through `SharedApi`. | `A2` |
| Disconnect doesn't delete rows, so cascades never fire | `live` predicate on native access and grants. A job updates the cards. | `A2` |
| Grants left behind when users, objects or orgs are deleted | Typed foreign keys with cascade | `A2` |
| Double-posting cards, cards stale after revoke | Grant and job in one transaction, keyed by `grantId`, plus an edit job | `A2` |
| Search showing things it shouldn't | Search embeds `where`. In v1 shared objects show under "Shared with you", not in search. | `A2` |
| AI drafting reading shared threads | `draft-context` stays native-only | `A1` |
| Slack rosters stale for guests and counts | Live `chat_conversation_members` plus `is_external` | `A3` |
| A guest who is a member of another org | Resolved as a `Member` only against the grant's org | `A3` |
| API key session has no org and too much power | User-owned keys, resolved in `Authentication`, capped by scopes | `A5` |

## Decisions

Decided 2026-10-25. Also: levels are view / reply / manage, billing is for admins and owners only, the default share audience is channel members, any member can share org-wide, guests ship before launch, and shares never expire.

| Question | Decision |
|---|---|
| What does "reply" on a shared email do? | A member replies from their own connected mailbox with the thread quoted and the owner cc'd. A guest replies on the Slack card thread. Nobody ever sends as the owner. |
| Can admins manage other admins? | Yes. That's Better Auth's default: only owners are protected. |
| What happens to shares a member made when they leave? | They're revoked and their cards updated. The shared content came from their mailbox, which is deactivated anyway. |
| Can grants widen what the brain sees? | Yes. A brain document is visible when every source it cites passes `where`, so native access and grants both count. Agents are still capped by their member. |
