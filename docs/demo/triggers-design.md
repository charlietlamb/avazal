# Live demo triggers

Use the [demo runbook](README.md#triggers) to fire events. Keep triggers on the normal sync or ingest path, rather than inserting final rows. The API remains development-only and loopback-only. The [API contract](../../packages/schema/src/dev/demo.ts), [presets](../../apps/server/src/dev/demo-presets.ts), and [integration tests](../../apps/server/tests/dev-demo.integration.test.ts) are the source for supported events and behavior.

- Scripted drafts go through the real draft checker. Match the fake response on the email's longest paragraph, not the subject. Keep the draft grounded in details in the email; the [preset test](../../apps/server/tests/dev-demo-presets.test.ts) exercises the checker.
- Calendar invites apply a provider-shaped change and deliver the matching email. The sandbox mailbox has no Calendar API, so the provider fetch is the one step skipped.
- Fire a chat message before replying to or editing it. A reaction without a message key can fall back to a seeded top-level message.
- The repository's Linear fake is not wired into the demo. Chat file triggers remain deferred: the sandbox cannot serve non-image bodies back.
- A merge stays merged until reset. Reset rewinds the in-memory player and recreates queues but keeps the attachment bucket. `demo:reset --reseed` recreates the bucket before seeding, never after.
