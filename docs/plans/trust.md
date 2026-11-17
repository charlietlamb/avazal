# Trust: privacy, security and the Slack bridge

Status: plan, 2026-11-17. Authorizes no implementation by itself. One phase is one PR unless a phase says otherwise.

Companies hesitate to connect Slack and Gmail to Avazal because we can read both. This plan makes three things true, in this order:

1. **Every claim we make is true in code.** No promise in the privacy policy, onboarding or settings that the code does not keep.
2. **Every power we hold is visible and reversible.** A user and an admin can see what Avazal can read and write, see what it did, switch features off and make us forget.
3. **Outsiders can check it.** A public trust page, named subprocessors, SOC 2 and Google's CASA assessment.

Designs: Paper "Charlie 2", page "Trust · privacy, security, Slack bridge", boards T1–T6, each marked Proposed with the phases it needs. Spec: `docs/design/trust-spec.md`. Board numbers and phase numbers are separate series: "board T3" is the Full sync settings screen, "phase T3" is AI controls.

## What other companies did

| Company | What earned trust | Applies to us as |
|---|---|---|
| OpenAI ([enterprise privacy](https://openai.com/enterprise-privacy/), [Google app data FAQ](https://help.openai.com/en/articles/10408842-google-app-data-controls-faq)) | No training on business data by default; never on connected Google data; admins choose which connectors exist | T0 copy, T3 AI controls, T4 admin allowlist |
| Anthropic ([Enterprise](https://support.claude.com/en/articles/9797531-what-is-the-enterprise-plan)) | Audit logs, SCIM, custom retention, customer-managed keys, US-only inference, trust centre on Vanta | T4 audit log, T6 trust centre, later BYOK on our existing per-scope keys |
| Cursor ([data use](https://cursor.com/data-use), [security write-up](https://simonwillison.net/2025/May/11/cursor-security/)) | Zero data retention with every model provider; a security page detailed enough to show the weak points | T3 ZDR, T0 public trust page that names the bridge and its risks |
| Cognition ([enterprise security](https://docs.devin.ai/enterprise/security-access/security/enterprise-security)) | SOC 2 Type II early, no training by default, integration permissions the installing admin can review | T6 SOC 2, T4 admin review |
| Glean ([Gmail](https://docs.glean.com/connectors/native/gmail/new-setup)) | Every tool runs as the asking user with that user's own permissions | Already true for mail and Slack; say so |
| Vanta ([trust centre](https://www.vanta.com/products/trust-center)) | A public portal with live controls and gated documents removes the security-review bottleneck | T6 |

The lesson is the same everywhere: specific, checkable statements beat reassurance. "Encrypted at rest. Only your team can see your messages." is reassurance. "Each mailbox has its own key in AWS KMS; disconnecting destroys it; these four companies process your data" is checkable.

## Where we are (audit, 2026-11-17)

Read from code, not a running system. Each line names its evidence.

**Already strong; say so publicly**

- Content is sealed per scope (`chat:<workspace>`, `mail:<account>`, `org:<org>`) with AES-256-GCM under KMS-wrapped data keys. `packages/db/tests/readable-columns.test.ts` fails CI if a new text column is neither sealed nor allow-listed (`docs/plans/encryption.md` phases 1–6).
- Disconnecting a mailbox or the last Slack account destroys that scope's key, so its rows and search index become unreadable at once (`mail-account-lifecycle.ts:73-82`, `chat-deletion.ts`).
- Desktop windows are sandboxed with context isolation, IPC checks the sender origin and decodes with Schema, and Electron fuses are set (`apps/desktop/src/main/ipc.ts`, `electron-builder.yml`).
- Email HTML is sanitised and rendered in a script-less sandboxed frame; remote images only load through the signed proxy, so tracking pixels never reach the sender (`email-html.ts`, `email-urls.ts`).
- Slack webhooks verify the v0 signature in constant time; Gmail push verifies Google's JWT (`signature.ts`, `push-verifier.ts`).
- No analytics, session replay or error-tracking SDK in any client or the server.
- Reply drafts go to Anthropic only when the member turns drafts on, and nothing is sent without approval (`member-settings.ts:11`).

**Claims that are not true today (fix first)**

| Claim | Where | Reality |
|---|---|---|
| "AI model providers … do not train their models on your data" | `privacy-policy.tsx:142` | Inbox sorting sends sender, recipients, subject and a 4,000-character body excerpt of **every** synced email to `api.typesafe.ai` (`packages/ai/src/services/jev/jev.ts:15`). It has no off switch and is not named. Retention terms are unknown. |
| "When you disconnect … we revoke our access" | privacy policy | Gmail revoke is best-effort and failures only log (`disconnect-mailbox.ts:62-85`). Slack tokens are never revoked on disconnect; `revokeToken` (`packages/slack/src/auth/oauth.ts:111`) is only used to reject guests. |
| "Delete the email data … within 30 days" | privacy policy | No purge job exists. Rows and S3 objects stay, sealed under a destroyed key (mail) or the live org key (attachments). |
| "When you delete your account, we delete your personal data within 30 days" | privacy policy | There is no account deletion. `disableOrganizationDeletion: true` (`packages/auth/src/auth.ts:232`) makes the key-destroying hook unreachable. |
| "Access to production systems is restricted and logged" | privacy policy | Nothing logs data access. KMS CloudTrail context is designed but not provisioned (`encryption.md` phase 7). |
| "Disconnecting deletes the key" vs "14 days" vs "30 days" | mailboxes page, older copy, policy | Three numbers. Pick one. |
| "Encrypted at rest. Only your team can see your messages." | `slack-step.tsx` | Avazal's servers can read content to sync and draft. Say exactly that. |
| Slack session "sealed" | `docs/plans/slack-session-sync.md:113` | The `xoxc` token is only ever in memory; the `d` cookie is in Chromium's cookie store. Docs must match. |
| SSE-KMS, multi-region key | `encryption.md` checklist | Dropped for cost: SSE-S3 and single region (`infra/server.sh:200`). |
| Privacy policy covers Slack | `privacy-policy.tsx` | The word "Slack" does not appear. Neither does the bridge. |

**Gaps (no false claim, but a reviewer will ask)**

- No customer-visible record of who or what read or changed data. Agent key requests only log rejections (`agent-authentication.ts:75`).
- An API key with `mail:send` sends with no approval, so an agent reading hostile mail over MCP can be steered into sending (`agent-scopes.ts`, `public/mail.ts:62,101`).
- No admin control over which agents, API keys or integrations members may use. `agent: manage` is defined but `routes/agents/keys.ts` doesn't check it. `sendingDomain` is defined and unused.
- Log redaction masks content field names but not `token`, `accessToken`, `refreshToken` or `authorization`, and never scans message strings or causes (`packages/crypto/src/log-redaction.ts`).
- No explicit CORS, rate limits or cookie flags on the server; no CSP or frame headers on the web app.
- Desktop: `script-src 'unsafe-inline'` and `img-src https:` in the app CSP (`protocol.ts:48-60`); on Linux `safeStorage` can fall back to a fixed key; the local MCP server trusts any local process that omits `Origin`.
- Scopes: `include_granted_scopes` pulls in unrelated past grants; `calendar.readonly` may be redundant beside `calendar.events`; Slack write scopes (`users:write`, `users.profile:write`, `dnd:write`, pins, bookmarks) are required up front.
- OAuth tokens are encrypted with better-auth's secret, not the KMS keyring, so they are not crypto-shreddable per scope.
- Session tokens in better-auth's `sessions` table are stored unhashed.

## The Slack bridge, stated plainly

The bridge is how Avazal becomes a full Slack client rather than a reader. We keep it. We stop being quiet about it.

**Why it exists.** Slack's OAuth tokens are refused on the endpoints behind the features people use every day (`not_allowed_token_type`): followed threads, saved items, drafts, sidebar sections, per-channel notification preferences, Lists views, accurate unread counts and the live event stream. The only credential Slack accepts there is the one its own web client uses. So on desktop, after the user signs in on Slack's own page, Avazal holds that web session (the `d` cookie plus an `xoxc-` token) and calls Slack the way the Slack app does.

**What it unlocks** (method evidence: `apps/desktop/src/main/slack/**`)

| Without the bridge (OAuth only, web) | With the bridge (desktop) |
|---|---|
| Recent messages in channels you're in, sending, reactions | Full history import (`conversations.history`, `.replies`) |
| — | Threads you follow, follow and unfollow, mark read (`subscriptions.thread.*`) |
| — | Saved items and reminders (`saved.*`, `stars.list`) |
| — | Drafts that match Slack on every device (`drafts.*`) |
| — | Your sidebar sections (`users.channelSections.*`) |
| — | Mute and notification settings (`users.prefs.*`, `conversations.listPrefs`) |
| — | Accurate unread counts (`client.counts`) and live typing and events (`rtm.connect`) |
| — | Lists views, channel automations, Slack Connect invitations |

**What it can do today, honestly**

- It reads the list above, and writes as the user: `chat.postMessage`, `drafts.*`, `saved.*`, `subscriptions.thread.*`, `users.prefs.setNotifications`, `lists.views.*`, `conversations.convertToPrivate`, plus a typing frame. Every write starts from an action the user took in Avazal.
- Nothing limits it to those methods. `SlackView.post(method, body)` and `slackApiPost` accept any string (`view.ts`, `transport/slack-http.ts:94`). The typed `SlackRequest` union (`packages/schema/src/desktop/slack/slack-request.ts`) is the only fence.
- The `xoxc` token lives only in main-process memory. The `d` cookie lives in the `persist:slack` Chromium partition, encrypted by the OS keychain through the cookie-encryption fuse. Neither is sent to Avazal's servers; the content the bridge reads is, sealed like the rest of Slack.
- "Turn off" stops reading but leaves the Slack session signed in on the computer (`desktop-slack.ts:152`). Only Avazal sign-out or removing the last Slack connection clears it.
- It removes `Electron` and `Avazal` from the user agent it presents to Slack (`transport/request-policy.ts:12`). To a Slack admin the session looks like a browser sign-in.
- It is not a published Slack API. Slack can change it without notice, and an Enterprise Grid admin who reviews sessions will see an extra browser session for the user.

**What changes (phase T1)**: consent before sign-in that says all of the above, a fail-closed method allowlist, a read-only mode, a local activity log, "Turn off" that signs out, a remote kill switch, and the bridge named in the privacy policy and trust page. Users who never install desktop are unaffected.

## Phases

| Phase | Deliverable | Depends on |
|---|---|---|
| T0 | Honest copy: privacy policy, onboarding, settings, docs, named subprocessors, public `/trust` page | None |
| T1 | Slack bridge: consent, allowlist, read-only, activity log, sign-out on turn off, kill switch | None |
| T2 | Revoke and delete: Slack revoke, reliable Gmail revoke, 30-day purge, account and org deletion, export | None |
| T3 | AI controls: sorting switch, Typesafe and Anthropic terms, send approval for agents | T0 |
| T4 | Access log and admin controls | T2 for deletion events |
| T5 | Hardening: logs, headers, CORS, rate limits, desktop CSP, scopes, token sealing | None |
| T6 | Proof: infra provisioning, CloudTrail alerts, Vanta, SOC 2, CASA, trust centre, pen test | T0, T4, T5 |

T0, T1, T2 and T5 can run in parallel. T0 ships first because it is the cheapest way to stop saying untrue things.

### T0 · Honest copy

**Files.** `apps/docs/security.mdx`, `apps/web/src/components/legal/privacy-policy.tsx`, `components/onboarding/slack-step.tsx`, `components/settings/mailboxes/*`, `components/settings/slack/full-sync-section.tsx`, `settings/slack-import/full-sync-row.ts`, new `apps/web/src/components/legal/trust-page.tsx` and route `/trust`, `docs/plans/slack-session-sync.md`, `docs/plans/encryption.md`.

- [ ] Privacy policy: add a Slack section (what OAuth reads, what the desktop bridge reads and writes, where the session lives) beside the Gmail and Calendar sections.
- [ ] Privacy policy: replace "AI model providers" with named subprocessors and purpose: AWS (hosting, KMS, S3, SQS, logs), Anthropic (drafts), Typesafe (inbox sorting), Google and Slack (the sources themselves), Resend (account email), Autumn (billing), Context.dev (organization logo lookup, domain only). The list lives on the trust page; the privacy policy links to it.
- [ ] Privacy policy: state retention per subprocessor as known. Until T3 lands, say Typesafe receives email excerpts for sorting and give its actual terms.
- [ ] Reword "revoke", "within 30 days" and "logged" to what T2 and T4 deliver, and ship that wording with those phases. Until then, describe today's behaviour.
- [ ] One deletion number everywhere: 30 days.
- [ ] Onboarding lock line: "Encrypted with a key per workspace. Avazal's servers read messages only to sync them and run features you turn on."
- [ ] `/trust` page, written like Cursor's: key hierarchy and scopes, what crypto-shredding means, what the bridge does and its risks, subprocessors, how to report a vulnerability (`security@`), what we have not done yet (SOC 2 in progress).
- [ ] Docs drift: `slack-session-sync.md` (no sealed token), `encryption.md` checklist (SSE-S3, single region).

**Evidence.** A test renders the trust page and asserts every subprocessor in the code (Anthropic, Typesafe, Resend, Autumn, Context.dev, AWS) appears. Screenshots of `/privacy` and `/trust`, light and dark.

### T1 · Slack bridge

**Files.** `apps/desktop/src/main/slack/transport/slack-http.ts`, `view.ts`, `desktop-slack.ts`, new `transport/slack-methods.ts`, `session/sign-in-sheet.ts`, `packages/schema/src/desktop/slack/*`, `apps/web/src/components/settings/slack/*`, new `components/settings/slack/bridge-consent.tsx`, `bridge-activity.tsx`.

- [ ] **Method allowlist.** `slack-methods.ts` exports `SLACK_METHODS: Record<SlackMethod, "read" | "write">`. `slackApiPost` and `SlackView.post` take `SlackMethod`, not `string`, and reject anything else with a typed `SlackMethodRefused`. A unit test lists every method and its kind, so adding one is a reviewed diff.
- [ ] **Read-only mode.** Per-workspace preference `bridgeMode: "full" | "read_only"`, default `full`. In `read_only` the choke point refuses every `write` method; UI actions that need one fall back to OAuth where Slack allows it (send, react) and otherwise show "Read-only in Slack settings".
- [ ] **Consent before sign-in.** "Turn on" opens the consent sheet (board T2) before `signInToSlack`. It names what is read, what is written, where the session lives, that this is Slack's web interface rather than its public API, and how to turn it off. A "Read only" checkbox sets the mode. Consent is stored with a version so changed wording re-asks.
- [ ] **Turn off signs out.** Rename to "Turn off and sign out of Slack on this computer". It runs `view.clear()` for that workspace's partition, closes the socket and drops the token. Keep "Pause" as the separate stop-reading action if needed.
- [ ] **Local activity log.** The choke point appends `{ at, team, method, kind, ok }` (no params, no token, no content) to a 7-day ring buffer in the main process, exposed read-only over IPC. Settings shows it (board T3). Writes are also reported to the server access log in T4 as `actor: "bridge"`.
- [ ] **Kill switch.** The server returns `bridge: { enabled, methods? }` in the desktop config. Desktop refuses bridge calls when disabled or for denied methods. A breaker pauses a workspace after 5 consecutive `invalid_auth` or `not_allowed_*` and shows Reconnect.
- [ ] **User agent.** Prototype calling Slack without stripping `Electron`/`Avazal`. If Slack accepts it, stop masking; if not, document why on `/trust`.
- [ ] **Schema guard.** A test that no desktop IPC schema has a field named `token`, `cookie` or `xox*`.

**Evidence.** Allowlist unit test; a desktop e2e (`apps/desktop/e2e`, Slack fake) that turns on with Read only, follows a thread and asserts no write reached the fake; screenshots of boards T2 and T3 built.

### T2 · Revoke and delete

**Files.** `packages/mail/src/services/mailboxes/disconnect-mailbox.ts`, `packages/gmail/src/revoke-access.ts`, `apps/server/src/routes/chat/workspaces.ts`, `packages/auth/src/connections/*`, `packages/auth/src/auth.ts`, `packages/db/src/schema/mail/drafts.ts`, new `apps/server/src/worker/purge.ts`, new `packages/auth/src/deletion/*`.

- [ ] **Slack revoke.** On disconnect call `revokeToken` for the user token and the bot token before `unlinkAccount`. Treat `invalid_auth` as already revoked.
- [ ] **Reliable Gmail revoke.** A failed revoke enqueues a retry (SQS, backoff, 7 days). The disconnect response returns `revoked: "done" | "pending"`, and the UI says which.
- [ ] **Purge.** A daily worker deletes rows of destroyed scopes and their S3 objects (`s3-attachment-store.ts:79`) older than 30 days since destruction. `onDelete: cascade` where drafts and classifications use `set null`. The sweep is idempotent and logs counts only.
- [ ] **Account deletion.** Settings → Privacy & security → Delete account. Revoke every provider token, destroy every scope the user alone owns, delete the user, queue purge. Owners of an org with other members must transfer or delete the org first.
- [ ] **Org deletion.** Remove `disableOrganizationDeletion`; gate behind owner plus typed confirmation; runs the existing `beforeDeleteOrganization` key destruction.
- [ ] **Export.** Settings → Privacy & security → Export: a zip of the user's own Avazal-authored data (drafts, instructions, settings, labels). Synced source content is excluded because it lives in Gmail and Slack.
- [ ] **Backups.** RDS automated backup retention ≤ 14 days, written into the runbook, so "destroyed" means unrecoverable within 14 days plus the 30-day purge.

**Evidence.** Integration tests with the Slack and Gmail fakes assert revoke calls; a purge test seeds a destroyed scope and asserts zero rows and objects after the sweep; e2e for account deletion.

### T3 · AI controls

**Files.** `packages/ai/src/services/outbox/ready-messages-live.ts`, `packages/ai/src/domain/classify-facts.ts`, `packages/db/src/schema/auth/member-settings.ts`, org settings schema, `packages/schema/src/agents/agent-scopes.ts`, `apps/server/src/public/mail.ts`, `packages/ai/src/services/drafts/*`.

- [ ] **Sorting switch.** `ai_sorting_enabled` per member, with an org override `ai_sorting: "members_choose" | "off"`. When off, `ready-messages-live.ts` does not create `Classify` jobs and settles through the rules-only path (`settleWithoutModel`). Default stays on for members; the switch and its vendor are shown in Privacy & security.
- [ ] **Vendor terms.** Get a DPA and written retention from Typesafe; get Anthropic zero data retention on the `ANTHROPIC_WORKSPACE_ID` workspace. Record both on the trust page. If Typesafe cannot offer zero retention, move sorting to Anthropic under ZDR.
- [ ] **Org AI switch.** `ai: "on" | "off"` at org level disables drafts and sorting for every member, for companies that must approve each vendor first.
- [ ] **Send approval for agents.** `mail:send` creates a draft that a human approves. A new `mail:send_direct` scope sends immediately, and only admins can grant it. MCP tools that reach people declare `requiresApproval`.
- [ ] **Draft link check.** Reject a generated draft that contains a URL not present in the thread or the owner's instructions; regenerate once, otherwise drop the draft.

**Evidence.** Unit test that no `Classify` job is created when off; integration test that a `mail:send` key produces a draft, not a send.

### T4 · Access log and admin controls

**Files.** New `packages/db/src/schema/audit/access-events.ts`, new `packages/audit/` service, `apps/server/src/public/agent-authentication.ts`, mutating route handlers, `apps/server/src/http/permit.ts`, `routes/agents/keys.ts`, new `/v1/audit` group in `packages/schema`, `apps/web/src/components/settings/audit/*`.

- [ ] **`access_events`** append-only: `id, organization_id, actor_kind (member | agent | api_key | bridge | staff | system), actor_id, action, object_ref, at`. `object_ref` is an id, never content. No update or delete grant for the server role except the retention sweep (1 year).
- [ ] **Writers.** `AgentAuthentication` after the scope check (every agent and key request, reads included); every handler that sends, deletes, shares or changes access; desktop bridge writes; T2 deletions; staff break-glass access.
- [ ] **Audit log page.** Settings → Organization → Audit log, admins only via `audit: read`. Filter by actor kind and person; export CSV (board T5).
- [ ] **Enforce defined gates.** `requirePermission({ agent: ["manage"] })` on key creation if admins must approve keys (org setting "Members can create API keys", default on); use `sendingDomain` on sending-health routes.
- [ ] **Allowlists.** Org settings for allowed coding-agent harnesses, allowed MCP clients and whether the Slack bridge may be used at all (`bridge: allowed | read_only | off`), enforced by T1's kill switch per org.

**Evidence.** Integration test that an agent read writes one event; page screenshots.

### T5 · Hardening

- [ ] **Logs.** Add `token`, `accessToken`, `refreshToken`, `authorization`, `cookie`, `xoxc`, `xoxp`, `xoxb` keys to `log-redaction.ts`; scrub message strings and causes for `xox[a-z]-` and `ya29.` patterns; the CI canary scan from `encryption.md` seeds a unique string into every sealed column and fails if it appears in logs.
- [ ] **Server.** Explicit CORS allowlist; rate limits on `/api/auth/*`, webhooks and `/v1/public/*`; explicit `Secure`, `HttpOnly`, `SameSite=Lax` cookies and a session lifetime; hash session tokens if better-auth 1.6 supports it, otherwise track for the 1.7 upgrade.
- [ ] **Web headers.** CSP, `frame-ancestors 'none'`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` at the host.
- [ ] **Desktop.** Move the theme boot script out of the HTML and drop `'unsafe-inline'`; restrict `img-src` to the media proxy; on Linux treat `safeStorage` backend `basic_text` as unavailable; a per-install bearer token for the local MCP server written into each agent config; allow only known route prefixes in the deep-link `open` route.
- [ ] **Scopes.** Drop `include_granted_scopes`; drop `calendar.readonly` if `calendar.events` covers every call; move Slack `users:write`, `users.profile:write`, `dnd:write`, pins and bookmarks write scopes to incremental consent when the feature is first used.
- [ ] **Tokens.** Seal OAuth access and refresh tokens with the keyring under their source scope, so disconnecting crypto-shreds the token too.

### T6 · Proof

- [ ] Provision `infra/server.sh` in production: KMS key, key-admin MFA role, SQS SSE, schedule `SweepKeys`. Run and log the production restore drill.
- [ ] CloudTrail alarm on any KMS `Decrypt` by a human principal; a break-glass runbook (`docs/runbooks/staff-access.md`) that writes a `staff` access event.
- [ ] Vanta: SOC 2 Type I now, Type II after a 3-month window; the trust centre at `trust.avazal.com` with policies, subprocessors and pen-test summary.
- [ ] Google OAuth verification and CASA for `gmail.modify` (restricted scope); remove the "Google shows a warning" note once approved.
- [ ] Slack Marketplace review for the OAuth app.
- [ ] Annual external pen test including the desktop bridge.
- [ ] Later, on demand: customer-managed keys (their KMS key wraps their `org:` and `mail:` data keys), SSO and SCIM, US or EU data residency.

## Risks

- **Slack changes the web API.** The allowlist and breaker contain the damage to one feature at a time. The OAuth path keeps basic Slack working.
- **Slack objects to the bridge.** Disclosure, read-only mode, admin `off`, and a client that identifies itself honestly are the strongest position available. Ask Slack partner contacts early.
- **Typesafe cannot meet zero retention.** Move sorting to Anthropic under ZDR (T3); the classifier interface already isolates the vendor.
- **Deletion is irreversible.** Typed confirmation, a 7-day grace period for account deletion with an email, and the purge acting only on already-destroyed scopes.
