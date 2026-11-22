# Demo triggers: design

Status: built on top of the demo lifecycle (`scripts/demo/demo.sh`, #578). This replaces the earlier proposal, which assumed the demo would run on linked Gmail and Slack fakes. It covers what each trigger does, why it goes through the path it does, and which events were left out.

## Goal

Fire believable events during a demo or recording: an email arriving, Slack activity, a story of several events in sequence. Each one lands in an already-open UI with no reload, and `demo:reset` puts everything back.

## Shape

```
bun run demo:trigger --list
bun run demo:trigger <event> [--preset name] [--from … --subject … ...]
bun run demo:trigger story <name>
Ctrl+Alt+D in the web app (dev builds), or /dev/demo
```

| Piece | Where |
| - | - |
| Wire schemas and paths, shared by server, CLI and panel | `packages/schema/src/dev/demo-triggers.ts` |
| Presets and stories, the only file a new dataset needs to edit | `apps/server/src/dev/demo/presets.ts` |
| Catalogue, preset resolution, story runner | `apps/server/src/dev/demo/demo-triggers.ts` |
| Email trigger | `demo-mail.ts`, `demo-inbox.ts`, `demo-mail-provider.ts`, `demo-draft-model.ts` |
| Slack triggers | `demo-chat.ts`, `../chat-sandbox-delivery.ts` |
| HTTP control endpoint | `apps/server/src/routes/dev/demo.ts`: `POST /api/dev/demo` (catalogue), `/api/dev/demo/trigger`, `/api/dev/demo/story` |
| CLI | `apps/server/scripts/demo-trigger.ts` (root script `demo:trigger`) |
| Panel | `apps/web/src/components/dev/demo/*`, `apps/web/src/demo/*`, route `/dev/demo` |

The CLI and the panel are both thin clients of the same endpoint, so an event and its presets are defined once.

## Why the sandbox path, not the fakes

The demo org's mailbox and Slack workspace are DEV_SANDBOX providers seeded by `scripts/demo/seed.sh`. Events injected through the Gmail or Slack fakes would land in a second, separately linked mailbox and workspace, and linking a fake to the test org makes `refuseRealConnections` block the next reseed. So each trigger feeds the sandbox providers and then runs the same pipeline a real provider event does:

- **Email.** The trigger appends a message to an in-memory demo inbox (`DemoInbox`) and enqueues the mailbox's `Sync` job, the same job a Gmail push enqueues. The demo sandbox provider (`demo-mail-provider.ts`) answers `pullChanges`, `fetchMessages` and `fetchBodies` from that inbox, so the message goes through real sync, the contacts projection, JEV classification (the stack's AI fake on the Gmail fake control server) and the draft trigger. The new thread files itself under Needs reply or Updates and its draft shows "Draft ready" live.
- **AI drafts.** The draft model is Anthropic with no URL override, and the offline guard blocks it. With `DEMO_SCRIPTED_DRAFTS=true` (set only by `demo.sh`) and DEV_SANDBOX on, `StackDraftModelLive` swaps in a model that returns the draft scripted on the preset, matched against the email body in the prompt. Drafts still pass the product's own checks, so presets must use a known contact and must not promise times or facts the email did not contain. Any other process gets the normal model.
- **Slack.** The sandbox chat provider now decodes a trusted delivery (`chat-sandbox-delivery.ts`). The trigger builds `ChatChange`s and calls `ChatIngest.receive` with `trusted: true`, which is the path a verified Slack webhook takes after its signature check. That writes through `ChatStore` and emits `chat_events`, so message lists, unread counts, thread reply counts and reactions update live.
- **Typing.** Slack has no typing event in the Events API; production gets it from the desktop socket. The trigger publishes the same `Typing` realtime signal with `notifyRealtime`, repeated every 3 seconds for `--seconds`.

The in-memory demo inbox lives in the server process, which `demo:reset` restarts, so reset clears it along with the database.

## Safety

- The routes are registered only when `DevSandbox.enabled`, which is false unless `DEV_SANDBOX=true` and always false in production (`dev-sandbox.ts`). With the sandbox off they return 404.
- Every dev route is wrapped in `onlyFromLoopback`, so a tunnelled or forged-origin request gets 403.
- The panel is mounted only in dev builds (`import.meta.env.DEV`) and is hidden until Ctrl+Alt+D. The server gate is the one that matters.
- `tests/demo-triggers.integration.test.ts` covers the catalogue, an email syncing into the inbox, a Slack message ingesting, a bad preset (400), a non-loopback request (403) and the sandbox-off 404.

## Events

| Event | Status | Path | Notes |
| - | - | - | - |
| `email` | Built | demo inbox, `Sync` job, classify, draft | `--kind newsletter` adds `List-Unsubscribe` and the Updates category |
| `message` | Built | trusted ingest | channel by `#name` |
| `reply` | Built | trusted ingest | replies to the latest top-level message unless `--thread <ts>` |
| `dm` | Built | trusted ingest | DM conversation found by member |
| `reaction` | Built | trusted ingest, `ReactionAdded` | on the latest top-level message |
| `typing` | Built | `notifyRealtime` `Typing` | `--channel` is `#name` or a member name for a DM |
| `edit` | Built | trusted ingest, `MessageUpserted` with `editedAt` | edits the sender's latest top-level message |
| `file` | Built | trusted ingest, `FileUpserted` + message | uses the fixture image |
| Calendar invite | Skipped | | The demo org has no calendar connected (`calendar_calendars` is empty after seed). Connecting one means linking the Gmail fake's calendar, which the seed guard refuses. Needs a sandbox calendar in the seed first. |
| Agent run or status | Skipped | | Needs a coding-agent credential in the seed. The runs list polls every 15 seconds rather than listening to the run feed, so a run would not appear live without a change in `apps/web/src/agents`. |
| Linear update | Skipped | | No Linear fake runs in the demo stack and no web surface listens to `LinearChanged`. |
| GitHub PR | Skipped | | No GitHub fake in the demo stack; work items poll (1.5 to 15 seconds). |
| Canvas edit, delete | Not attempted | | Canvas refresh polls every 30 seconds. Delete would be a `MessageDeleted` change through the same ingest path if needed. |

## Presets and stories

`presets.ts` imports people from `apps/server/src/dev/seed/people.ts` for email senders and names Slack members and channels as they appear in the chat board (`@avazal/fixtures` `chatBoard`). `tests/demo-presets.test.ts` fails if a preset names a member or channel the board does not have, or a story step names a missing preset. A new dataset only needs to edit that file.

Stories run on the server as a daemon fiber: each step waits `afterMs` after the previous one, and a failing step is logged and skipped. The endpoint returns as soon as the story starts.

## Verification (22 November 2026)

On a fresh `demo:up`, a headless Chromium session kept the app open while every event was fired from both the CLI and the panel. Each change appeared with no reload. `demo:reset` afterwards returned `demo:checksum` to the post-up values exactly. The `investor-ping` story was recorded end to end.

## Known gaps

- Email in the demo and Slack in the demo come from different fixture worlds today (Maya is a Northwind investor in mail and a design lead in Slack). The dataset rework should align them; only `presets.ts` changes.
- The Gmail and Slack fakes' control servers are unused by the triggers. If the demo moves onto linked fakes, the triggers can switch to `/deliver` plus a signed push and Slack `/post`, keeping the same CLI, endpoint and panel.
