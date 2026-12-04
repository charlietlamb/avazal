# Linear: issues next to Slack to-dos

## Goal

Bring any Linear issue into Avazal: see it in the Todo sheet beside Slack Lists, change it there, and mention it in chat as a live chip. "Send to Linear" turns a message or a Slack to-do into an issue. Linear stays the system of record for its issues and Slack stays the system of record for its to-dos. Avazal is the place you work on both, and it never copies Linear's whole product.

## Five rules

1. **One workspace per organization.** An org admin connects one Linear workspace once, the way GitHub is connected. Nobody else signs in to Linear.
2. **The app acts, the person is credited.** The connection uses `actor=app`, so it keeps working after the admin leaves. Every comment and new issue passes `createAsUser` and `displayIconUrl` for the Avazal member, so Linear shows "Dana (via Avazal)". `issueUpdate` takes neither, so field edits show as Avazal in the issue history.
3. **People match by email.** A member's Linear user is the one with the same email. "My issues" is `assignee.email eqIgnoreCase <member email>`. There's no per-person link table until someone's emails differ.
4. **Linear is read live.** There's no issue mirror. Reads go to Linear's GraphQL API, and webhooks tell clients what to refetch. A mirror only arrives if the ref budget below is missed.
5. **Slack to-dos stay first-class.** Linear is a second `TaskSource`, never a replacement. Sending a to-do to Linear leaves the to-do open in Slack, and posts the issue link to it as a comment.

## Connecting

A Linear OAuth app owned by Avazal, with scopes `read,write,issues:create,comments:create` and `actor=app`.

| Setting | Value |
|---|---|
| `LINEAR_CLIENT_ID` | The OAuth app's client id |
| `LINEAR_CLIENT_SECRET` | The OAuth app's client secret (secret) |
| `LINEAR_WEBHOOK_SECRET` | The OAuth app's webhook signing secret (secret) |
| Callback URL on the app | `https://api.avazal.com/v1/linear/connection/callback` |
| Webhook URL on the app | `https://api.avazal.com/webhooks/linear/events`, with Issues, Comments, Issue labels and OAuth app revoked enabled |
| `LINEAR_API_ORIGIN`, `LINEAR_APP_ORIGIN` | Tests only. They point at the fake and must be loopback |

The flow mirrors GitHub's:

- `POST /v1/linear/connection` (admins only) stores an intent (`linear_connect_intent`: org, user, session, ten minutes) and returns the authorize URL.
- The callback checks the intent against the same session, exchanges the code with the client secret, reads `organization { id name urlKey }`, and upserts `linear_connection`.
- Access tokens last 24 hours, and refresh tokens last 30 days and rotate on every refresh. Both are sealed under the org's key. A refresh happens within five minutes of expiry, under a per-connection advisory lock, so two requests never spend the same refresh token.
- Disconnecting revokes the token at `/oauth/revoke` and deletes the row. An `OAuthApp revoked` webhook deletes it too.

## Reading

Everything is one GraphQL call to `https://api.linear.app/graphql`, with one shared issue selection so every read returns the same `LinearIssue`.

| Read | GraphQL |
|---|---|
| Teams | `teams { id key name states labels }` |
| Views | `customViews { id name team }` |
| Team issues | `issues(filter: { team: { id } })` |
| View issues | `customView(id).issues(first: 50, after)` |
| My issues | `issues(filter: { assignee: { email: { eqIgnoreCase } } })` |
| One or many issues (routes and refs) | `issues(filter: { or: [{ id: { in } }, { team: { key }, number }] }, includeArchived: true)`. `IssueFilter` has no identifier field, and aliased `issue()` calls fail the whole query when one is missing, so a single filtered call serves both |

Pages are 50 issues. Archived issues are excluded unless a ref names one.

## Linear as a task source

`LinearSourceRef` is `LinearTeam { teamId }`, `LinearView { viewId }` or `LinearMine {}`. It lives beside the Slack `TaskSourceRef` rather than inside it, so the sheet adopts Linear sources without the shared union changing under it. The source picker uses `GET /v1/linear/teams` and `GET /v1/linear/views` alongside My issues. `GET /v1/linear/tasks` accepts an optional `team` or `view` (neither means My issues) and returns a `LinearTaskSource` (a `TaskSource` plus `truncated` after 200 issues). `PATCH /v1/linear/tasks/:key` takes `TaskValueUpdate` edits, and `POST /v1/linear/tasks/:key/comments` takes `TaskCommentCreate` comments. The sheet, views, filters and pane stay as they are, and the source maps onto the existing schema:

| Linear | `TaskField` | Notes |
|---|---|---|
| Title | `Text`, role `title` | |
| Identifier | `Text`, not editable | Shown before the title |
| State | `Choice` `status` | One option per workflow state. `state.type` maps to `ChoiceGroup`: triage and backlog → `backlog`, unstarted → `todo`, started → `doing`, completed → `done`, canceled → `canceled`. `done` is derived from the group |
| Priority | `Choice` `priority` | 1 Urgent, 2 High, 3 Medium, 4 Low, 0 No priority |
| Assignee | `Person`, single, role `assignee` | |
| Due date | `Date`, role `due` | |
| Labels | `Choice` `select`, multi | Team and workspace labels |
| Comments | `capabilities.comments: "native"` | Read through the same comment bridge, written with `commentCreate` |

- Team members and assignees become the source's `members`, using the chat `Member` shape keyed by Linear user id. When their email matches a Slack member, the client shows that person's Slack avatar so one person looks the same everywhere.
- Views come from Linear's custom views, read-only. Saving a view stays Slack-only, and local `TaskView` edits work the same for both sources.
- `capabilities.create` is true for teams. For views and "My issues", New item asks for a team.

## Writes

Each write is one mutation, applied optimistically and reconciled by the webhook. Routes take the issue by identifier or UUID and resolve it to the UUID first. An id Linear refuses, such as another team's state or label, is `LinearInvalid` and answers 400.

| Edit | Mutation |
|---|---|
| Status, assignee, priority, title, description, due date, labels | `issueUpdate(id, input)` with only the changed fields |
| Comment | `commentCreate { issueId, body, createAsUser, displayIconUrl }` |
| New issue | `issueCreate { teamId, title, description, createAsUser, displayIconUrl }` |

Descriptions and comments are Markdown both ways. Rich text from the composer goes through the existing Markdown export, so mentions become plain names and links stay links.

## Live updates

`POST /webhooks/linear/events`:

1. Reads the raw body (capped at 1 MB) and checks `Linear-Signature`, the HMAC-SHA256 of the raw body under `LINEAR_WEBHOOK_SECRET`.
2. Rejects deliveries whose `webhookTimestamp` is more than 60 seconds away from `Clock`.
3. Stores the facts (`Linear-Delivery` id, Linear org, type, action, entity id and issue id) in `linear_delivery`, deduplicated on the delivery id. Titles and bodies are never stored.
4. Answers 200 within Linear's 5-second budget. `OAuthApp revoked` deletes the connection in the same request.

Each newly stored issue delivery sends the realtime hint `LinearChanged { issueIds }` to every org connected to that Linear workspace, and the chat event stream names it `linear`. Clients invalidate `["linear", …]` and `["ref", "lin", …]`, so there are no new channels.

## Refs and chips

- **Parser** (`refs/parsers/linear.ts`): `https://linear.app/<workspace>/issue/<TEAM-123>[/slug]` becomes `LinearIssue { workspace, identifier }`. The URL is the reference, as for every other kind.
- **Bare identifiers** like `ENG-123` aren't URLs, so they're never stored. In the composer, `@ENG-123` or typing an identifier finds the issue through `/v1/refs/search`, and the Linear kind answers identifier-shaped queries with an exact lookup. Choosing it inserts the issue URL with the identifier and title as text. Agents write URLs too.
- **Kind**: prefix `lin`, and ids are `lin_<identifier>`. `resolve` only answers refs whose `workspace` matches the org's connection, in one filtered `issues` call. Phase 1 adds a 60-second cache per (org, identifier). The summary is `LinearIssue { id, url, title, identifier, state { name, type, color }, priority, assignee }`.
- **Chip** (later, web): state glyph in the state colour, identifier, then title. Opening it shows the issue in the side pane. An unconnected org shows the Unavailable pill ("Linear issue") and opens Linear.

## Send to Linear

- **From a message**: the message menu offers Send to Linear. It opens the New item dialog with the team picker, the title from the message's first line, and a description with the quote and permalink. After `issueCreate`, `attachmentLinkURL` attaches the Slack permalink, and the issue URL is posted in the thread as the person, where it renders as a chip.
- **From a Slack to-do**: the same dialog, prefilled from the item. The to-do stays open, and gets a comment with the issue URL. Its pane shows the chip.
- For rules and agents, creating a Linear issue is an `outward` catalog operation (`ambient.md` → Proposals for outward actions): under a run key it returns a `Proposal`, and a person approves it in this same dialog.

## Data

This table records the original plan and its route history. The legacy private routes marked below were removed in [clean-up A (#1262)](https://github.com/charlietlamb/avazal/pull/1262); the Linear task routes and single-issue GET were retained.

| Route | Method | Reads / writes | Built |
|---|---|---|---|
| `/v1/linear/connection` | GET | Connection status: `configured`, and the workspace's `name` and `urlKey`, or null | ✓ |
| `/v1/linear/connection` | POST | Creates an intent and returns the authorize URL. Admins only | ✓ |
| `/v1/linear/connection/callback` | GET | Exchanges the code, binds the workspace, and redirects to settings | ✓ |
| `/v1/linear/connection` | DELETE | Revokes the token and deletes the connection | ✓ |
| `/v1/linear/teams` | GET | `LinearTeam[]` with states and labels | ✓ |
| `/v1/linear/views` | GET | `LinearView[]` | ✓ |
| `/v1/linear/issues?team=\|view=&cursor=` | GET | `LinearIssuePage`. With neither, the member's own issues | Removed in clean-up A (original status: ✓) |
| `/v1/linear/issues/:key` | GET | `LinearIssue`, by UUID or identifier | ✓ |
| `/v1/refs/resolve`, `/v1/refs/search` | POST, GET | Linear kind added to `ObjectKinds`; search answers identifier-shaped queries | ✓ |
| `/webhooks/linear/events` | POST | Verifies, dedupes and stores delivery facts | ✓ |
| `/v1/linear/issues/:key` | PATCH | `LinearIssueUpdate` (title, description, `stateId`, `assigneeId`, priority, `dueDate`, `labelIds`; at least one) → `issueUpdate`, returns `LinearIssue` | Removed in clean-up A (original status: ✓) |
| `/v1/linear/issues/:key/comments?cursor=` | GET | `LinearCommentPage`; an app comment's `author` is the person, with `via: "Avazal"` | Removed in clean-up A (original status: ✓) |
| `/v1/linear/issues/:key/comments` | POST | `{ body }` → `commentCreate` as the member, returns `LinearComment` | Removed in clean-up A (original status: ✓) |
| `/v1/linear/issues` | POST | Send to Linear: `issueCreate` + `attachmentLinkURL` | Removed in clean-up A (original status: Phase 3) |

The separate `GET /v1/linear/sources` route was also removed in clean-up A. The source picker still uses the teams and views reads above.

## Storage

| Table | Columns | Notes |
|---|---|---|
| `linear_connect_intent` | `id` (state), `organization_id`, `user_id`, `session_id`, `expires_at` | Consumed by the callback |
| `linear_connection` | `organization_id` (PK), `linear_organization_id` (unique), `name`, `url_key`, sealed `access_token` and `refresh_token`, `expires_at`, `connected_by`, `connected_at` | One per org |
| `linear_delivery` | `id` (`Linear-Delivery`), `linear_organization_id`, `type`, `action`, `entity_id`, `issue_id`, `received_at`, `handled_at` | Facts only |

## Code

- `packages/schema/src/linear/`: `LinearIssue`, `LinearTeam`, `LinearView`, `LinearIssuePage`, `LinearApi`, `LinearWebhooksApi`, plus the `LinearIssue` ref and summary in `refs/`.
- `packages/linear/`:
  - `linear-config` (the `LinearConfig` service, from env in production and pointed at the fake in tests)
  - `graphql/` (queries and wire schemas)
  - `linear-provider` (the `LinearProvider` service: OAuth exchange, refresh, revoke and every read; all calls take a `Redacted` token)
  - `repositories/linear-connections` (sealed tokens, refresh under lock)
  - `repositories/linear-object-kind`
- `packages/fakes/src/linear/`: a wire-level fake (GraphQL by operation name, plus the OAuth token and revoke endpoints) used by the provider, connection and API tests. `packages/contract` checks that the fake's replies decode with the provider's schemas (`linear-fake-schemas.test.ts`, hermetic), and compares them with real Linear (`linear.contract.test.ts`, skipped without a personal API key in `LINEAR_CONTRACT_API_KEY`).
- `apps/server`: `routes/linear.ts`, `routes/linear-connection.ts`, `routes/linear-connect-store.ts`, `routes/webhooks/linear.ts` and `linear-delivery.ts`, mirroring the GitHub files. `connection-actor.ts` and `webhooks/signed-body.ts` are shared with GitHub.

## Performance budget

- **Ref resolve:** one Linear call per message page for uncached refs, then 60 s cached. That's p95 under 250 ms cold, and it blocks only the `withRefs` read that contains Linear URLs. If that's too slow, links render as Unavailable pills first and the client resolves them after paint.
- **Lists:** one call per 50 issues. Linear's complexity limit fits 50 issues with labels at about 2,500 points.
- **Rate limits:** OAuth apps get 5,000 requests an hour per workspace. Webhooks, not polling, keep data fresh.

## Phases

0. **Foundation** (this change): plan, schemas, provider and fake, contract test, connect, webhook intake, the four reads, and the ref parser and kind.
1. **Read in the sheet:** the task source mapping, the source picker gains Linear teams, views and My issues, chips render, and the delivery worker sends realtime hints.
2. **Write:** `issueUpdate`, the comment bridge, and New item for Linear sources.
3. **Send to Linear:** from messages and to-dos, and as an outward proposal.
4. **Later, only once needed:** per-person Linear links when emails differ, an issue mirror, projects and cycles.

## Risks

- **Email mismatch.** People whose Linear email differs from their Avazal email see no "My issues", and writes are credited to the app. This is fixed by the Phase 4 link.
- **Refresh token rotation.** Losing the lock race would spend a refresh token twice and disconnect the org. The advisory lock avoids that. A refresh Linear refuses disconnects the org, so settings asks an admin to reconnect instead of retrying forever.
- **Private teams.** The app sees what the authorizing admin's workspace grants. Issues in private teams the app can't see resolve as Unavailable, which never leaks that they exist.
