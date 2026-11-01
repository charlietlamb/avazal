# Avazal Slack bridge

Chrome extension that syncs personal Slack state the public API does not expose. Today it syncs followed threads.

This is a dev harness. The shipping path is the desktop app (`apps/desktop/src/main/slack/`), see `docs/plans/slack-session-sync.md`.

Slack's `subscriptions.thread.*` methods reject OAuth tokens (`not_allowed_token_type`) and cookie-only requests (`not_authed`). They need the signed-in web client's session. The worker therefore injects `readSlackSession` (`src/slack-page.ts`) into an open `app.slack.com` tab (`chrome.scripting`, MAIN world). It refuses to run on any other origin, finds the team's token in `localConfig_v2` (including Enterprise Grid workspaces keyed under another id), calls `auth.test` and reads every page of `subscriptions.thread.getTimestamps`. It returns the raw `auth.test` and page JSON plus a `complete` flag. The token never leaves the page. If one Slack tab cannot read the team, the worker tries the next.

The worker decodes that output with the shared Slack schemas (`@avazal/slack/auth-test`, `@avazal/slack/thread-subscriptions`), maps it with `@avazal/slack/followed-threads` (deduped, all-zero `last_read` as unread) and calls the Avazal API with the user's existing Avazal session cookie:

1. `GET /v1/chat/workspaces` finds active Slack connections (`@avazal/schema/chat-connection-ref`). A 401 here fails the whole sync.
2. For each one whose Slack session matches (`@avazal/slack/session-identity`: same member, and team or enterprise id), it sends `PUT /v1/chat/workspaces/:workspaceId/followed-threads` with the complete snapshot.

Any failure for one workspace (no tab, Slack error, account mismatch, import error) becomes a `skipped` outcome for that workspace only.

The server rejects a snapshot for a different Slack member. It follows listed threads (`source: provider`), unfollows provider-followed threads missing from the snapshot, ignores unknown conversations and queues reply fetches for newly followed roots. A partial Slack read is never sent, because a partial snapshot would unfollow threads.

Sync runs on install, browser startup, every 15 minutes, from the popup and when `app.slack.com`, the Avazal origin or a trusted extension sends `"sync"`. External senders only get the status back; the popup gets the per-workspace outcomes.

## Build and load

```sh
bun apps/slack-bridge/build.ts --origin http://localhost:3005
```

Load `apps/slack-bridge/dist` with **Load unpacked** on `chrome://extensions`. Keep Slack open and stay signed in to Avazal at the same origin. `--trust-extension <id>` allows another extension, such as a test driver, to start a sync.

Not covered yet: follow/unfollow and read writes back to Slack, saved items, preferences and native drafts.
