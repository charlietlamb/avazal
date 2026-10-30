# Avazal Slack bridge

Chrome extension that syncs personal Slack state the public API does not expose. Today it syncs followed threads.

Slack's `subscriptions.thread.*` methods reject OAuth tokens (`not_allowed_token_type`) and cookie-only requests (`not_authed`). They need the signed-in web client's session. The worker therefore runs `readFollowedThreads` inside an open `app.slack.com` tab (`chrome.scripting`, MAIN world). It reads every page of `subscriptions.thread.getTimestamps` there, and only thread IDs and read markers leave the page. Slack credentials never reach the worker or Avazal.

The worker then calls the Avazal API with the user's existing Avazal session cookie:

1. `GET /v1/chat/workspaces` finds active Slack connections.
2. For each one whose team and member match the browser's Slack identity, it sends `PUT /v1/chat/workspaces/:workspaceId/followed-threads` with the complete snapshot.

The server rejects a snapshot for a different Slack member. It follows listed threads (`source: provider`), unfollows provider-followed threads missing from the snapshot, ignores unknown conversations and queues reply fetches for newly followed roots. A partial Slack read is never sent, because a partial snapshot would unfollow threads.

Sync runs on install, browser startup, every 15 minutes, from the popup and when `app.slack.com`, the Avazal origin or a trusted extension sends `"sync"`.

## Build and load

```sh
bun apps/slack-bridge/build.ts --origin http://localhost:3005
```

Load `apps/slack-bridge/dist` with **Load unpacked** on `chrome://extensions`. Keep Slack open and stay signed in to Avazal at the same origin. `--trust-extension <id>` allows another extension, such as a test driver, to start a sync.

Not covered yet: follow/unfollow and read writes back to Slack, saved items, preferences and native drafts.
