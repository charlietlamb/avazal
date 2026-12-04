# Live demo triggers

Use the [demo runbook](README.md#triggers) to fire events. Keep triggers on the normal sync or ingest path, rather than inserting final rows. The [routes](../../apps/server/src/routes/dev/demo.ts) and [payload schemas](../../packages/schema/src/dev/demo.ts) define the API; the [presets](../../apps/server/src/dev/demo-presets.ts) and [integration tests](../../apps/server/tests/dev-demo.integration.test.ts) show supported events and behavior.

- [Email](../../apps/server/src/dev/demo-mail.ts) delivers to the sandbox provider inbox and enqueues the ordinary mail sync job. The worker pulls, hydrates and classifies that mail as usual; the demo uses the stack's fake Jev, which treats questions as needing a reply. For a preset with a draft, the [player](../../apps/server/src/dev/demo-player.ts) registers it at `POST /anthropic/demo/draft` on the Gmail fake control server before delivering; the model call goes to `POST /anthropic/v1/messages` on the same server. No live Anthropic key is needed on the demo stack. After sync resolves the new message to a thread, the demo explicitly requests a draft through the same service as **Draft reply**. That request is separate from automatic drafting, which [skips senders with no prior contact threads](../../packages/ai/src/domain/drafts/should-draft.ts). Match the fake response on the email's longest paragraph, not the subject. The real checker still runs; no invented numbers, links, times, or commitments. The [preset test](../../apps/server/tests/dev-demo-presets.test.ts) exercises it.
- [Calendar invites](../../apps/server/src/dev/demo-calendar.ts) convert a provider-shaped event with the same `changeOf` as calendar sync, apply it to the seeded owner's calendar, then deliver the matching invitation email for the event panel's **From your inbox** link. The sandbox mailbox has no Calendar API, so the provider fetch is the one step skipped. For a full provider fetch, use the [Calendar fake setup](feature-map.md#gmail-and-calendar-fake-walkthrough).
- [Chat](../../apps/server/src/dev/demo-chat.ts) feeds `MessageUpserted` and `ReactionAdded` into the same ingest entry point as the Slack webhook; typing sends a realtime hint. Replies and edits target a previous demo message by key or the latest top-level demo message in that channel. A reaction without a message key can fall back to the newest seeded top-level message.
- The repository's Linear fake is not wired into the demo. Chat file triggers remain deferred: the sandbox cannot serve non-image bodies back.
- [GitHub merge](../../apps/server/src/dev/demo-github.ts) sends a signed `pull_request` closed webhook from the fake to `/webhooks/github/events`. Normal reconciliation fetches the merged PR and completes the watched **Invoice layout v3** todo. The PR stays merged until reset restarts the fake. Reset also rewinds the in-memory player and recreates queues but keeps the attachment bucket. `demo:reset --reseed` recreates the bucket before seeding, never after.
- [Agent runs](../../apps/server/src/dev/demo-agents.ts) use the same start service as **New run**, with a seeded scripted connection. The [scripted harness](../../packages/agents/src/harness/fake/fake.ts) streams the transcript and pauses on a prompt containing `?`. This is why `agent-run-question` stops at **Needs you** while `agent-run` goes to review, without a real vendor action.

Keep preset senders, channel keys, and PRs aligned with the [shared story fixture](../../packages/fixtures/src/story.ts). Choose **Customer escalation** for the incoming email and Slack thread followed by an agent run, or **Hiring** for Rosa's invitation after the chat thread. The picker also offers **Investor follow-up**, **Busy Monday morning**, and **Ship it**.

## Local API

All routes below share the `/api/dev/demo` prefix. They are absent (404) with the sandbox off. The [loopback guard](../../apps/server/src/routes/dev/loopback-guard.ts) returns 403 when the request URL or host, origin, or forwarded address metadata fails its checks. It does not verify the socket peer. Keep the sandbox API on loopback; do not publish these endpoints or forward them through a public listener. In production the server logs that `DEV_SANDBOX` was refused and [leaves the sandbox disabled](../../apps/server/src/dev/dev-sandbox.ts); it does not abort startup.

| Route | Body | Returns or does |
| - | - | - |
| `GET /presets`, `GET /scenarios` | — | Available presets and scenarios |
| `GET /state` | — | Scenario, position, playing state, and the last 30 fired events |
| `POST /fire` | `{ preset }` or `{ event }` | Fire a named preset or a one-off custom event |
| `POST /next` | — | Next step of the scenario, or next default email |
| `POST /scenario` | `{ name }` | Select and rewind a scenario |
| `POST /play`, `POST /stop` | `{ intervalMs? }` for play | Play the rest of the scenario or stop |

Unknown presets or scenarios and unavailable events return a readable 409; malformed bodies return 400. Player state lives in the server process.
