# Trust spec

Source: Paper file "Charlie 2", page "Trust · privacy, security, Slack bridge", boards T1 to T6. Paper is the source of truth: when a decision changes, the board changes first, then this spec, then the code. Plan and phases: `docs/plans/trust.md`.

Board numbers (T1 to T6) and plan phases (T0 to T6) are separate series. This spec always says "board T3" or "phase T3".

Every board is **Proposed**: nothing on this page is built. Each board names the plan phases it needs, and no copy ships before the behaviour it describes.

Decisions the boards carry:

- Every sentence is a fact the code keeps. Never "bank-grade", "military-grade", "fully secure" or "only you can see". Avazal's servers read content to sync it and run features; say that.
- The Slack bridge is called **Full sync** in the product and "desktop bridge" in the chip beside it. It is explained before Slack's sign-in page ever appears, and it can always be turned off in one place.
- Capability copy, the subprocessor list and retention numbers each live in one module that the settings pages, the privacy policy and `/security` all read.
- A future feature is hidden until it ships, never drawn as if it works.

## T1 · Settings → Privacy & security

Route `/settings/privacy`, Account group, last. Phases T0 (copy, processors), T2 (export, delete), T3 (AI switches).

| Element | Value |
|---|---|
| Column | Shared 680px settings column. Title "Privacy & security", description "What Avazal can reach, who processes it, and how to make us forget." |
| What Avazal can reach | `SettingsCard`, one row per connection: 20px source mark, title "Slack · Northwind", one-line capability, 128px status lane (`StatusPill`), 104px action lane ("Details"). The Full sync row carries a "Desktop bridge" chip and shows only on desktop or once the bridge has been on. Bridge status words: Full, Read only, Paused, Off, Needs sign-in. |
| AI that reads your mail | Rows: Inbox sorting (Typesafe), Reply drafts (Anthropic). Vendor in `ink-subtle` beside the title; description says what is sent; `Switch` saves at once. Org override disables it with "Turned off by your admin". |
| Who processes your data | Three lanes: vendor, purpose, terms. The terms lane says what the contract says: "API terms", "Unconfirmed" or a signed term. "Zero retention" only once signed (phase T3). "Full list and terms ↗" opens `/security#processors`. |
| Your data | Export (job, emailed link, Download for 7 days) and Delete your account (opens board T6 b). Hidden until phase T2 ships. |
| Footer | "How Avazal is built, including the Slack bridge and what we haven't finished yet: avazal.com/security" 12/16 `ink-subtle`. |

## T2 · Full sync consent before sign-in

Desktop only. Opens from Turn on (board T3), the sidebar notice and onboarding (board T6 d). Phase T1.

| Element | Value |
|---|---|
| Frame | Shared dialog frame, 480px (`width="details"`). Title "Turn on Full sync for Northwind". |
| Why | "Slack only lets apps like Avazal see part of your account. Full sync signs in to Slack on this Mac, the way Slack's own app does, so Avazal can show the rest." |
| What you get | Four checked lines: full history; followed threads, saved items and reminders; drafts that match Slack; sidebar sections, mutes and exact unread counts. |
| What Avazal does | Ruled table, label lane 64px: Reads, Writes ("Only when you act in Avazal … Never on its own."), Keeps (sign-in stays on this computer in the OS store, never reaches Avazal's servers; messages it reads are stored encrypted), **Know** (only line in attention ink: Slack's web interface, not its public API; Slack can change it; an admin may see a browser sign-in), Stops (Settings → Slack signs out at once). |
| Read only | Checkbox, description "Never change anything in Slack through this sign-in. Following, saving and drafts stay in Avazal." Admin `read_only` pre-checks and disables it ("Set by your admin"); admin `off` hides Turn on everywhere. |
| Footer | "How the bridge works ↗" (opens `/security#slack-bridge`, which lists every allowed method from the allowlist module), Not now, primary "Sign in to Slack" with ⌘↵. |
| Keys | Esc and Not now close and record nothing. Focus starts on Sign in to Slack. |
| Keeps, per platform | macOS Keychain, Windows Credential Manager, Linux system keyring; Linux without a keyring says the sign-in lasts for this session only. |
| Consent record | `{ workspaceId, version, mode, at }`, stored before Slack's sign-in sheet opens. Changing any Reads/Writes/Keeps/Know/Stops line bumps `version` and asks again. |

## T3 · Settings → Slack → Full sync

Replaces today's one-line Full sync row in `components/settings/slack/full-sync-section.tsx`. One group per workspace after "Open Slack to". Phase T1.

| Element | Value |
|---|---|
| Header | "Northwind · Full sync on this Mac", "Signed in to Slack here as … since 12 Nov. The sign-in never leaves this Mac." |
| Mode | Two-segment control, Full / Read only, saves at once. Admin read only disables Full with tooltip "Set by your admin". |
| Turn off and sign out | Neutral button, opens board T6 c. Clears the `persist:slack` partition, the in-memory token and the socket. |
| Why Full sync exists | Comparison table: Feature, Slack app access, Full sync. Rows: read and send; full history (app access: "15 a minute", the unlisted-app page limit in `packages/slack/src/transport/tiers.ts`); threads you follow; saved items and reminders; drafts on every device; sidebar sections, mutes, exact unread counts; live typing and instant updates. No row may claim what the allowlist does not permit. |
| Activity on this Mac | Header "Last 7 days · N reads · N writes. Kept on this Mac only; no message content." Filters All, Writes, Blocked. Rows: time, plain-language action, method in mono, 104px kind lane (Read, Write, or a "Read only" pill for Blocked). Empty: "Nothing yet. Full sync activity shows here for 7 days." |
| Web | Comparison table plus "Full sync runs in the desktop app"; no Mode, Turn off or Activity. |
| States | Off: table plus "Full sync · Off" with Turn on (board T2). Needs sign-in, Paused (breaker tripped after repeated auth errors): status word plus Reconnect. |

## T4 · Settings → Organization → Security policy

Route `/settings/security`, Organization group after Members, owners and admins only. Phases T1, T3, T4.

| Element | Value |
|---|---|
| AI | Members choose (default), On for everyone, Off for everyone. Off stops new jobs at once. |
| Full sync on desktop | Allowed (default), Read only, Off. Sent in the desktop config and enforced at the method allowlist. Usage line from bridge access events. |
| Email sent by agents | Draft first (default) or Send directly; Send directly exposes `mail:send_direct` to admins in the API key picker. |
| Coding agents | Toggle chips; turning one off revokes its stored keys after a confirm naming affected members. |
| Data | Facts, not controls, read from the retention module. Delete organization opens board T6 b. |
| Audit | Every change writes an access event: actor, setting, old → new. |

## T5 · Settings → Organization → Audit log

Route `/settings/audit`, `audit: read`. Phase T4.

| Element | Value |
|---|---|
| Table | 880px column, shared `DataTable`, 44px rows, lanes When 96, Who 220, Object 180. |
| Who | Round avatar for people, square for agents, keys and the bridge; kind and owner in `ink-subtle`. Staff rows are the only ones in attention ink. |
| Action, Object | Plain sentence from the event type; object id in mono, middle-truncated, copy on click. Never subjects, channel names or text. |
| Filters | Search, kind segments, date range in overflow, Export CSV of the filtered set. Cursor pagination; skeleton keeps row height. |
| Empty | "Nothing yet. Agent reads, writes and access changes show here." |

## T6 · Disconnect, delete, turn off, onboarding copy

Phases T2 (a, b), T1 (c), T0 (d).

| Element | Value |
|---|---|
| Frame | Shared dialog frame, 400px. Esc and Cancel close. Focus starts on Cancel for a and b. Danger action button for a and b; neutral for c. |
| a · Disconnect a mailbox | "Your Gmail is untouched. In Avazal:" then timed rows. After phase T2: At once "Google access revoked. Mailbox key destroyed, so its mail can't be read."; In 30 days "Every message, draft and file erased." Until then: "We ask Google to revoke access. Mailbox key destroyed, so its mail can't be read." and no 30-day row. |
| Disconnect Slack | Same layout: "At once: Slack token revoked, workspace key destroyed. On this Mac: Full sync signs out." The revoke line ships with the revoke call. |
| b · Delete your account | Revokes Slack and Google, destroys keys, erases within 30 days, 7-day grace from the email. Type DELETE (case sensitive) enables the button. Hidden until account deletion exists. |
| c · Turn off Full sync | "Slack signs out on this Mac and Avazal stops reading through it. Messages already synced stay until you disconnect Slack. Followed threads and saved items stop updating." Button "Turn off and sign out". |
| d · Onboarding | Replace "Encrypted at rest. Only your team can see your messages." in `components/onboarding/slack-step.tsx` with "Encrypted with a key per workspace. Avazal's servers read messages only to sync them and run features you turn on." On desktop add: "Next you can turn on Full sync, which signs in to Slack on this Mac for history, followed threads and drafts. We'll explain it first." |

## Data

| Board | Reads | Writes |
|---|---|---|
| T1 | The mailbox list Connected accounts already reads, `GET /v1/chat/workspaces`, `GET /v1/mail/settings/ai` (reply drafts), desktop bridge status over IPC | Existing reply-drafts setting write; Parked: inbox sorting switch, `POST /v1/account/export`, `DELETE /v1/account` |
| T2 | Parked: org bridge policy in desktop config | Parked: consent record (desktop local config) and `bridgeMode` |
| T3 | Parked: activity ring buffer over IPC | Parked: `bridgeMode`, sign-out over IPC |
| T4 | Parked: `GET /v1/organization/security` | Parked: `PUT /v1/organization/security` |
| T5 | Parked: `GET /v1/audit` (cursor, filters), CSV export | None |
| T6 | Existing disconnect routes | Existing disconnect routes; Parked: account and org deletion |

## Gaps

- Every Parked route above: none exists. Each lands with its phase in `docs/plans/trust.md`.
- Typesafe and Anthropic retention terms are unconfirmed; the terms lane must say so until a signed agreement exists.
- Audit coverage today: only rejected agent requests are logged. Board T5 shows nothing truthful until phase T4.
- The bridge has no method allowlist yet. The comparison table and `/security` method list depend on it.
