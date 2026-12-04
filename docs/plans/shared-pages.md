# Shared pages: any object at a link, usable after one Slack sign-in

> Historical Workspace design. The Slack sign-in and growth assumptions below are not current Ledger requirements. See the [Ledger plan](../ledger/plan.md) for current product scope.

Draft 1, 2026-11-28. Revised after architecture audit 2026-11-28. Builds on `object-refs.md`, `access.md` and `access-implementation.md` (AI). The growth reasoning is in `docs/strategy/avazal-plan.html`. Checked against `main` at `b6a90775c`; anything marked "new" isn't there yet. Sharing is not built twice: every grant, level and view record here is `access.md`'s. Phases P0–P3 are built as `slack-app-implementation.md` S9a–S9d.

## Goal

Every channel tab (a Todo list, a board view, a canvas) and every single item opens at its own URL as a full-page artifact. The page shows just that object, with no app shell. After one "Continue with Slack" click, anyone who can see the object in Slack can use it in full: tick items off, add, assign and comment. Viewers never install anything.

Why it matters: a link works everywhere (Slack, email, Linear, X), and the person who opens it is using Avazal without installing it. Teammates work in the #team Todo from a link. In a Slack Connect channel such as `autumn-mintlify`, both companies work in the same list each week, which is the cross-company loop from the growth plan, built on something people come back to.

## Rules

1. **One object, one URL, three views.** A Slack unfurl card, the shared page and the in-app pane all render the same object. The page and the pane use the same component.
2. **The page is the app in a smaller frame.** `TasksTab` renders inside a `SharedFrame`. There's no second UI to keep in sync.
3. **Never show anyone more than Slack shows them.** Native access is Slack's own: channel membership, or a public channel in your workspace. A link grants nothing unless its owner adds a `Link` grant ("Anyone with the link"), which is read-only.
4. **Viewing needs only identity.** Slack sign-in asks for `openid`, `email` and `profile`. Broader Slack access is asked for only when a feature needs it (rule 7).
5. **The workspace decides membership.** A person whose Slack team is connected to an approved org joins it on sign-in, with no invite and no waitlist.
6. **No dead ends.** Every denied state says who to ask or what to do next.
7. **Ask for scopes at the moment of need.** Viewing needs identity. Editing a Slack List as yourself needs `lists:read` and `lists:write`, asked once at the first edit. "See what you owe" needs the history scopes. The desktop app asks for the rest.

## URLs

| URL | Renders | Notes |
|---|---|---|
| `/o/lst_<fileId>` | A list tab (table or board, using the list's saved view) | `?view=<viewId>` picks a saved view |
| `/o/tsk_<fileId>.<itemId>` | One item: fields, the source message and its thread, comments | Replaces the in-app `?item=<fileId>:<itemId>` deep link |
| `/o/doc_<id>` | A canvas or document | Read view first, then edit where capabilities allow. Phase 3 |
| `/o/arun_<id>` | An agent run: summary, diff, logs | Phase 3. Until then run notices link to the in-app run view, `/agents?run=<id>` (SA S4), and S9d repoints them here |

- **One URL scheme: `/o/<id>`.** It's what `objectUrl` already builds (`packages/schema/src/refs/parsers/avazal.ts`). `access.md`'s card link `/shared/:grantId` is dropped: Slack cards link to `/o/<id>` too, and the viewer's access comes from `Access.level`, not from a grant id.
- **New prefixes `lst` and `tsk`.** `ObjectPrefix` (`packages/schema/src/refs/object-id.ts`) has `mthr`, `cevt`, `doc`, `chcv`, `arun` and `lin` today, so these two are added and registered under the chat `objectKind` (`packages/chat/src/repositories/chat-object-kind.ts`). Slack file ids (`F…`) and list item ids are globally unique, so the id is an encoding of them, with no table and no migration.
- **`/o/$id` moves out of `_authed`** (`apps/web/src/routes/_authed/o/$id.tsx`) into its own route. Today it only redirects into the app shell. It now renders the page frame, with its own gate (below), so a public object renders for a signed-out visitor.
- **Inside the app nothing changes.** In-app links keep opening the side pane. "Open in Avazal" on a page goes to the full app, or to the desktop app once the user has opted in (Linear's pattern).

## Continue with Slack

### Provider

A new Better Auth `genericOAuth` provider, `slack-signin`, sits next to `slackProvider` in `packages/auth/src/connections/chat-providers.ts`.

| Setting | Value |
|---|---|
| Discovery | `https://slack.com/.well-known/openid-configuration` |
| Scopes | `openid`, `email`, `profile` |
| Sign-up | Allowed. `slackProvider` stays a connection with `disableSignUp: true`. |
| Claims used | `https://slack.com/team_id`, `https://slack.com/user_id`, `email`, `name`, `picture` |
| Account linking | Slack sign-in never auto-links by email; linking is explicit from a signed-in session. Slack workspace admins and SCIM set member emails, so a Slack-verified email is not proof of ownership. |
| Return | `callbackURL` carries the `/o/...` path, so people land on the page they clicked |

Session lifetime is set explicitly to 30 days, refreshed daily (`expiresIn`, `updateAge`). Better Auth's defaults are used today. Once someone has signed in, links open instantly.

### Membership

`planMembership` in `packages/auth/src/membership/membership-plan.ts` gets one rule ahead of the email-domain rule: **join the org whose connected Slack workspace has this `team_id`.** That's more accurate than the email domain: contractors and personal addresses still land in the right org. When the org has access, `billing.hasAccess(org)` passes and `AccessPending` never fires.

### Who sees what

| Visitor | State | Sees |
|---|---|---|
| Signed out, object is "Anyone with the link" (P3) | Read-only page | The page, plus a bar: "Continue with Slack to edit" |
| Signed out, anything else | Sign-in card | "Sam shared a todo list from #team at Autumn." Private channels say "a private channel". No content. One button. |
| Member of the org, in the channel (or a public channel) | Full page | Everything the list's `TaskCapabilities` allow |
| Member of the org, not in the private channel | Denied | "You're not in this channel. Ask Sam to add you." |
| Another org, in the channel (Slack Connect) | Full page as `Guest` | The same verbs as in Slack, on this object only |
| Another org, not in the channel | Request access | The request-access page, with referral credit from the link |
| Link revoked or object deleted | Gone | "This link no longer works. Ask Sam for a new one." |

### Slack guests

`slackProvider` revokes Slack guest accounts today ("Slack guest accounts can't connect to Avazal yet"). `slack-signin` lets them through as a `Guest` principal, limited to the channels they're in. That's the same rule that applies to Slack Connect partners.

## Access

This needs the parts of `access.md` that aren't built yet: the `Guest` principal, `SharedApi`, `PrincipalAuthentication`, `ObjectPolicy` and the `Access` service (AI steps A1–A3; A0 is built). Ensure moves from session creation into `Authentication` in AI A0.2, which lands before P0, because S8 and S9a wait for it, so a guest who signs in never gets an empty workspace.

- **Native access** comes from the synced conversation roster. A Slack Connect member appears there with their own team, and the guest check matches the Slack `user_id` from sign-in against it.
- **Verbs** come from the list itself. `TaskCapabilities` (`create`, `comments`) and Slack's own list permissions already say what this viewer may do. Guests get exactly that.
- **Share levels** are `access.md` grants, set per object from the page's Share button through `AccessApi` (`POST /v1/access/grants`, `DELETE /v1/access/grants/:id`). There are no share tables of our own.

| Level | Who | How |
|---|---|---|
| Channel (default for every list, item and canvas) | Whoever is in the Slack channel, both companies in a Slack Connect channel | Native access from the roster; no grant row |
| Anyone with the link | Anyone, read-only | P3. A grant with the new `Link { token }` `Grantee`, level `view`. Off by default. Only the creator or an org admin can add it (`share: revokeAny` covers revoking). Pages are `noindex`. |

- **`Grantee` and `ShareableRef` additions, P3** (`packages/schema/src/access/object-ref.ts`, new in AI A2.1): `Link { token }` joins `Person`, `Conversation` and `Organization`, and `ShareableRef` gains `ChatList`, `ListItem` and `Canvas`. `access_grants` gets a `link_token_hash` column (the token is shown once and stored hashed, with a one-grantee check that now counts it), and typed `chat_files`/`chat_task_rows` columns with composite `sameTenant` foreign keys, so deleting a list cascades its grants. A `Link` grant only ever reaches level `view`.
- **Revoking** sets `revoked_at`, so the link 404s at once. Crypto-scope destruction (access.md rule 9) also ends every share.
- **Views** are `access_events` rows (action `viewed`), not a table of ours. `access_events` gains a nullable `metadata` jsonb for `{ teamId, referralCode }`, and a signed-out viewer has no actor. Rows are kept a year, which is enough for referral credit and the adoption funnel.

## Writing as the viewer

Every write goes to Slack first (`slack-surface.md`). A viewer who signed in with identity only has no Slack token to write with.

1. **The viewer has a Slack connection:** write with their token. Nothing changes.
2. **The viewer doesn't:** at the first edit, ask once: "Let Avazal edit Slack lists as you." This is an incremental OAuth for `lists:read` and `lists:write` only. Then retry the edit. For someone in a partner org, this installs the Avazal app in their workspace, which may need their admin's approval. That counts as a cross-company install, and it's tracked as one.
3. **Comments** follow the same path. `CommentsAccess` of `link` falls back to opening the item in Slack.

4. **Guests (S9b):** a Slack Connect partner or a Slack guest account reads the synced snapshot of lists in channels on their roster, and an edit answers `LISTS_CONSENT`. A partner's consent installs Avazal in *their* workspace (S9b-2). Once their own account there is active, their edits go to Slack with that token through their workspace's copy of the Connect channel. The install must belong to the team our workspace records for that partner (Slack user id plus team, like sign-in). The token is always the partner's own, and the write never uses the bot token. A revoked account goes back to `LISTS_CONSENT`. Slack guest accounts stay read-only, and `slackProvider` still revokes their sign-in token, because a guest account has no workspace token of its own to write with.

Not chosen: writing with the bot token under the viewer's name. It would attribute the edit to Avazal rather than the person, and Slack's list API may need the bot in the channel (to verify).

## The frame

- **Header:** workspace icon › #channel › tab name; live presence avatars; Share; "Open in Avazal". **Body:** the existing component (`TasksTab`, `TaskItemPane`, the canvas renderer) at full width. **Footer, for non-members only:** "Made with Avazal · Request access", which carries the referral code.
- **No sidebar and no app-wide ⌘K.** The page keeps its own keyboard shortcuts: `N` for a new item, `J`/`K` to move, `X` to complete.
- **Item pages** show the source message and its thread above the fields, from the `Message` column's `TaskRef`. That's the "link one todo and they see it straight away" case.
- **Design tokens only.** Light and dark. One brand button per view (New item). The empty, loading and denied states follow `states-spec.md`, and skeletons follow `no-layout-shift`.
- **Paper first.** Draw three boards on "Avazal run": the list page, the item page, and the sign-in card with every state in the table above. Each starts as "No design" on the index board.

## Live updates

`/v1/chat/events` is scoped to a member's whole account. Shared pages get a stream scoped to one object.

- The stream's audience is `access.md`'s `SharedChanged` signal, so a revoke or a channel leave ends it with the same cached audience as every other stream. `GET /v1/shared/objects/:id/events` sends `file.changed` for that list or canvas only, plus, from P3, `presence` (who's viewing, kept in memory with a 30-second heartbeat).
- Members already on `/v1/chat/events` still get the same invalidations. The new stream doesn't replace it.

## Slack unfurls

- Add the `links:read` and `links:write` bot scopes, plus `avazal.com` as an app unfurl domain.
- Handle `link_shared` and reply with `chat.unfurl`, using a Block Kit card:
  - **List:** title, "21 open · 19 done", the top three open items, and an Open button.
  - **Item:** title, owner, status and due date.
  - Cards never set `color` on attachments.
  - Emoji render from Slack emoji names through `chat_emoji` (the standard set plus the workspace's custom emoji, `ChatReads.emoji`), on cards and on the page. An unknown name stays as `:name:` text.
- **Who can see the card decides what it shows.** A card has content only when everyone who can read the channel the link was posted in can see the object: every roster member of that channel, guests and a Slack Connect partner team included, is in the object's conversation roster, or the object's conversation is public and internal and the posting channel is internal. Otherwise:
  - In a shared (Slack Connect) channel, or one with guests, the card is the generic "Shared from Avazal" with no title.
  - From a private-channel source in an internal channel, the card reads "<name> shared a todo list from a private channel at <workspace>", with no content, as the signed-out sign-in card does.
- To verify:
  - Whether a `link_shared` event needs the bot in the channel.
  - Whether the poster's unfurl shows to the partner org in a Slack Connect channel.
- Outside Slack, the server returns Open Graph tags for `/o/:id`. Public objects get their title. Everything else gets a generic "Shared from Avazal" card.

## API

`SharedApi` is one group, `access.md`'s, behind `PrincipalAuthentication`. Its routes are keyed by object id (the `<id>` in `/o/<id>`), not grant id. Who builds what:

| Route | Owner |
|---|---|
| The group, `PrincipalAuthentication`, `GET /v1/shared/objects/:id` (resolve the object and the viewer's level, or return the redacted card), `POST /v1/shared/objects/:id/reply`, attachment downloads | AI A3.2 (mail threads first). SP extends the resolve to `lst`, `tsk` and `doc`, adding the frame data (breadcrumb, sharer). |
| `GET /v1/shared/objects/:id/events` (object-scoped SSE) | SP, new |
| List and item routes under `/v1/shared/lists/:fileId/...` (`tasks`, `items`, `items/:itemId`, comments, `view`): the same handlers as `chatSurfaces`, mounted for `Member` and `Guest` | SP, new |
| Creating and revoking a link or a channel grant | AI A2.2's `AccessApi`; SP only calls it |

Resolve returns the redacted card to a viewer with no access, which is what the sign-in card and the request-access page render. SP adds no tables.

## Phases

| Phase | Scope | Done when |
|---|---|---|
| P0 (SA S9a) | `slack-signin`, team-based auto-join, `/o/$id` out of `_authed`, `SharedFrame` with list and item pages for **members**, incremental list scopes on the first edit | A teammate with no Avazal account goes from a link in Slack to ticking an item in under 10 seconds |
| P1 (S9b) | `Guest` (AI A3.2), `SharedApi`, the object-scoped stream, Slack guest accounts | A Mintlify engineer ticks an item on Autumn's shared list |
| P2 (S9c) | Unfurls, Open Graph, `viewed` events and referral credit | Pasting a link in Slack shows the card. A request that came from a page is credited. |
| P3 (S9d) | `Link` grants, canvases, agent run pages, presence | The Share menu has both levels, and canvases open as pages |

Tests:

- **Integration** (slack-fake): OpenID sign-up, team join, the guest roster check, revoked links.
- **E2E:** a signed-out visit to `/o/lst_…`, then fake Slack sign-in, then an edit, then the update shows live in a second session.
- **Leak tests:** a member of another org who isn't in the channel gets the request-access page and never the content.

## Open decisions

| Decision | Recommendation |
|---|---|
| Can Slack Connect guests edit, or only view? | Edit, mirroring what Slack lets them do on that list |
| How a viewer without a Slack token writes | Incremental `lists:*` OAuth at the first edit, not bot writes |
| Who can add a `Link` grant | The object's creator and org admins; read-only only |
| Are viewers and guests billable seats? | No. Seats are people who use Owed, agents or the desktop app (incident.io's free-viewer model). |
| Session length | 30 days, refreshed daily |
| Let Slack guest accounts in as `Guest` | Yes, limited to their channels |
