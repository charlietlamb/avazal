# Live demo triggers

During a demo or recording, Charlie fires a realistic event (an email, a Slack message, a reply, a reaction, someone typing) and it lands live in the already-open app. Triggers are app-driven: the in-app panel is the primary control, the Avazal Demo desktop window embeds the same panel, and `bun run demo:trigger` is a thin wrapper over the same endpoint.

## Shape

```
/dev/demo panel ─┐
overlay (⌘⇧D) ───┼─▶ /api/dev/demo/* ─▶ DemoPlayer ─┬─▶ DemoMail ─▶ SandboxInbox ─▶ Sync job ─▶ provider pull ─▶ hydrate ─▶ classify ─▶ draft
desktop window ──┤   (DEV_SANDBOX +                  ├─▶ DemoChat ─▶ ChatIngest.receive(sandbox delivery) ─▶ realtime
demo:trigger ────┘    loopback only)                 └─▶ DemoGithub ─▶ GitHub fake merge ─▶ signed webhook ─▶ reconciliation ─▶ todo completion
```

| Piece | Where |
| - | - |
| Presets and scenarios (the one data file) | `apps/server/src/dev/demo-presets.ts` |
| Event and API schemas | `packages/schema/src/dev/demo.ts` |
| Player: fire, next, scenario, play, stop, log | `apps/server/src/dev/demo-player.ts` |
| Mail delivery | `apps/server/src/dev/demo-mail.ts`, `packages/mail/src/services/providers/sandbox-inbox.ts` |
| Chat delivery | `apps/server/src/dev/demo-chat.ts`, `apps/server/src/dev/chat-sandbox-delivery.ts` |
| GitHub merge | `apps/server/src/dev/demo-github.ts`, `apps/server/scripts/e2e/stack-github-fake.ts`, `apps/server/src/dev/seed/demo/github.ts` |
| Routes | `apps/server/src/routes/dev/demo.ts` |
| CLI | `scripts/demo/trigger.ts` |
| Scripted drafts | `POST /anthropic/v1/messages` and `/anthropic/demo/draft` on the Gmail fake control server |

## Real paths only

No trigger writes a database row itself.

- **Email.** The demo mailbox is the sandbox mail provider. A trigger hands the message to `SandboxInbox`, the sandbox provider's inbox, and enqueues the same `Sync` job a Gmail push enqueues. The mail worker pulls changes from the provider, applies headers, hydrates bodies, notifies readiness, and the AI pipeline classifies it (the demo stack points Jev at the Gmail fake control server, which marks questions as needs-reply). When a preset carries a draft, the trigger scripts that draft on the fake Anthropic endpoint and requests a draft for the synced thread through `DraftTrigger.request`, the service behind the app's "Draft reply" button, because automatic drafting skips senders with no prior thread.
- **Slack.** The demo workspace is the sandbox chat provider. A trigger encodes a delivery (`MessageUpserted`, `ReactionAdded`) and calls `ChatIngest.receive` with the sandbox provider, the same entry point the Slack webhook uses. Typing goes through `notifyRealtime`, the channel Slack typing events use. Replies and edits target a message the panel fired earlier, by key or the latest one in the channel. A reaction without a key falls back to the newest seeded top-level message, so it works when fired first.
- **GitHub.** `demo:up` runs the GitHub fake on port 3046, serving the seeded installation, `REPOSITORY` and `PULLS` from the story. The `github-merge` preset asks the fake to merge Invoice v3; the fake sends the signed `pull_request` `closed` webhook to `/webhooks/github/events`, and reconciliation reads the merged pull back and completes the watched "Invoice layout v3" todo through the same merge rule a real merge uses. A merged pull stays merged until `demo:reset`, which restarts the fake.

## API

All routes are registered only when `DEV_SANDBOX` is on (it is refused under `NODE_ENV=production`) and answer only loopback requests (403 otherwise). With the sandbox off they do not exist (404).

| Route | Body | Does |
| - | - | - |
| `GET /api/dev/demo/presets` | | Presets with name, label, surface, kind |
| `GET /api/dev/demo/scenarios` | | Scenarios and current state |
| `GET /api/dev/demo/state` | | Scenario, position, playing, last 30 fired events |
| `POST /api/dev/demo/fire` | `{ preset }` or `{ event }` | Fire a preset or a custom event |
| `POST /api/dev/demo/next` | | Next step of the active scenario, or the next default email |
| `POST /api/dev/demo/scenario` | `{ name }` | Pick and rewind a scenario |
| `POST /api/dev/demo/play` | `{ intervalMs? }` | Play the rest of the scenario |
| `POST /api/dev/demo/stop` | | Stop playing |

Unknown names return 409 with a readable `error`; malformed bodies return 400. State lives in the server process, so a reset (which restarts the server) rewinds everything.

## Presets and scenarios

A scripted draft still goes through the app's draft checker, so it must read like a real model draft: no numbers, links or times that are not in the email, no "I'll get back to you", no "Tuesday works". The fake model matches it on the email's longest paragraph, since the subject is not part of the draft prompt. `apps/server/tests/dev-demo-presets.test.ts` checks every scripted draft passes.

Retargeting to the demo dataset (`apps/server/src/dev/seed/demo/story.ts`) is a one-file edit of `demo-presets.ts`: the `mail`, `member` and `channel` maps at the top. Senders already match the demo story (James Wu, Ana Ruiz, Ben Carter, Nina Alvarez, Rosa Lindqvist). Slack members and channels use the canonical chat seed ids until that dataset lands.

Scenarios: Investor follow-up, Customer escalation, Busy Monday morning, Hiring, Ship it. Customer escalation ends with an agent run; Hiring ends with Rosa's calendar invite.

Calendar invites (`calendar-invite`, `calendar-invite-rosa`) build a Google event, convert it with the same `changeOf` that calendar sync uses and apply it to Charlie's seeded primary calendar through `CalendarEvents.apply`, so the grid updates live from its change notification. The matching "Invitation: …" email then arrives through the sandbox inbox, and the event panel links to it under "From your inbox". The demo mailbox has no calendar API behind it, so the provider fetch is the one step skipped.

Agent runs (`agent-run`, `agent-run-question`) start a run through `RunControl.start` on the demo's scripted agent key, exactly as the New run button does. The scripted harness streams the transcript; a prompt containing "?" stops at Needs you, otherwise the run ends in review.

## Not built, and why

| Trigger | Status |
| - | - |
| Linear update | Infeasible today. The demo org has no Linear connection and there is no Linear fake. |
| File in chat | Deferred. The sandbox chat provider keeps uploads in memory and cannot serve non-image bodies back (see feature map). |

## Reset

`demo:reset` restarts the server, so the player, the sandbox inbox and chat targets start empty. A plain reset purges and recreates the SQS queues and keeps the attachments bucket, so document and attachment bodies referenced by the snapshot still open. `demo:reset --reseed` recreates the queues and the bucket before seeding, never after.
