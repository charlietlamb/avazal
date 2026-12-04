# Choosing a demo fixture

Use the [Brindle demo](README.md) for a repeatable recording with populated mail, chat, calendar, agents, and files. Use the [hermetic provider stack](../development/cloud-e2e.md#hermetic-stack) when the point is to exercise OAuth or the provider's real sync protocol. **Use test org** signs in as `charlie@avazal.test` in the seeded org; it is not the same as linking the Gmail or Slack fake through OAuth.

| Path | Use it for | Limits |
| - | - | - |
| [Brindle demo](README.md#demo-story) | Cohesive seed data and [live triggers](README.md#triggers): incoming mail, chat activity, invitations, agent runs, and GitHub merge-to-todo. | Mail/chat use the sandbox provider adapters. A calendar invite demonstrates the change/apply path, not a Calendar API fetch. |
| [Plain test-org fixtures](../../apps/server/src/dev/seed/test-org.ts) | Review seeded inbox, compose, and Slack UI without provider credentials. Use the plain fixtures, including the mail rendering corpus, for QA rather than recording Brindle's story. | Do not infer that a surface is connected from demo or onboarding copy or from a seeded row. In the [sandbox chat adapter](../../apps/server/src/dev/chat-sandbox-session.ts), message search returns no matches, ordinary reactions, pins and deletes are no-ops, and image reads serve a fixture. Seeded UI does not prove provider behavior. |
| Gmail/Calendar fake | Connect a separate user through Gmail OAuth and exercise real mail and calendar sync against the fake. | Starts without the Brindle story or seeded chat. See the provider walkthrough below. |
| [Slack fake](../../apps/web/e2e/specs/40-slack-agent-runs.spec.ts) | Verify Slack OAuth, inbound chat and real Slack-side agent mentions against the fake. | Set `E2E_SLACK_PORT` to start it and link it to a separate org. There is no Linear connection in the Brindle stack. |
| [GitHub fake in the plain stack](../../apps/web/e2e/specs/42-todo-sheet-slack.spec.ts) | Exercise branch-to-PR linking and todo completion: link [the `dev` branch](https://github.com/brindle/billing-api/tree/dev), then use `/control/open` and `/control/merge` for PR #7. | Set `E2E_GITHUB_PORT` to seed the installation and enable this flow. Merge returns 409 if already merged; reopen through `/control/open` to replay. Brindle uses the same fake repository (`brindle/billing-api`) with its story PRs and merge presets. |

The [test-org reseed guard](../../apps/server/src/dev/seed/sandbox-connections.ts) refuses to reseed any org with a non-sandbox mailbox or chat provider, including OAuth-connected fakes. Don't bypass that protection to combine fixtures. To prove a scripted AI draft or signed GitHub merge without either provider's live credentials, use the [demo trigger paths](triggers-design.md) rather than writing final rows.

For plain-fixture walkthroughs, use the interactive approval cards in **#billing-approvals**; the sandbox [resolves their app actions](../../apps/server/src/dev/chat-sandbox-provider.ts). For an agent run without a vendor key, the E2E stack enables the scripted harness; [the connection spec](../../apps/web/e2e/specs/71-connect-agent.spec.ts) shows how to connect it. Brindle seeds it already.

## Gmail and Calendar fake walkthrough

1. Create a separate user and link Gmail with both mail and calendar scopes through `POST /api/auth/oauth2/link` with `providerId: "gmail"`. See the [inbox spec](../../apps/web/e2e/specs/15-gmail-inbox.spec.ts) and [calendar spec](../../apps/web/e2e/specs/17-calendar.spec.ts) for the fake sign-in and callback.
2. On the fake control server, use `POST /deliver` with `from`, `subject`, `text`, `labelIds: ["INBOX", "UNREAD"]`, and a recent `internalDate` for mail. Use `POST /calendar/event` with `calendarId`, `summary`, and `start` and `end` objects containing `dateTime` (or `date` for an all-day event). Use the fake owner email (`E2E_GMAIL_OWNER`, default `olive@northwind.example`) as the primary calendar's ID, **not** the literal `primary`.
3. For initial sync or when push and local schedules are off, enqueue `SweepStale` as [the E2E helper](../../apps/web/e2e/support.ts) does. Install the AWS CLI and set `AWS_ENDPOINT_URL_SQS` and `MAIL_QUEUE_URL` from the running hermetic server's environment. Use only the local fake endpoint and its queue, never a production queue:

   ```sh
   AWS_ACCESS_KEY_ID=test AWS_SECRET_ACCESS_KEY=test aws --region us-east-2 \
     --endpoint-url "${AWS_ENDPOINT_URL_SQS:?set the local fake SQS endpoint}" sqs send-message \
     --queue-url "${MAIL_QUEUE_URL:?set the hermetic mail queue URL}" \
     --message-body '{"_tag":"SweepStale"}' --message-group-id schedule \
     --message-deduplication-id "sweep-$(date +%s)"
   ```

   Waiting on the inbox alone doesn't trigger a provider pull. Calendar events can update live once the fake Calendar watch is registered; the calendar spec checks both paths.

Before each Brindle take, reset and sign back in: opening mail and chat can change unread counts; sandbox in-memory mutations and merge state also carry over until reset. Use the fresh-date reset when onboarding, due dates, and the calendar need to match the new day. The [original plain-fixture survey](https://github.com/charlietlamb/avazal/blob/9b790cda55d65b8f954ad59206d32c01e2ad978c/docs/demo/feature-map.md) is historical: its counts, missing live paths, and proposed shortcuts are not a description of today's Brindle demo.
