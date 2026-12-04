# 0004. Slack ephemeral messages and the live socket

Status: Accepted

## Context

Slack's private (ephemeral) messages never reach history or the Events API; only the desktop session's live socket sees them. They have to be rendered and acted on client-side, and their buttons cannot go through the server.

## Decisions

### Ephemerals come only from the live socket

Ephemeral messages never reach history; the live socket is the only place they arrive, change and go (`EphemeralChanged`). The Events API never delivers private replies, only the RTM socket does, and the real-Slack e2e relay filters on `is_ephemeral`. Applies to `apps/desktop/src/main/slack/live/slack-live-frames.ts` (`EphemeralChanged`) and `apps/desktop/e2e/real-slack/event-relay.ts` (`isEphemeral`).

### State changes refresh snapshots immediately

Mute, follow and saved changes made anywhere refresh the snapshots straight away. Applies to `apps/desktop/src/main/slack/live/slack-live-frames.ts` (`StateChanged`).

### Ephemerals replace in place

Slack replaces a private message in place, so a newer one keeps the older one's spot. Applies to `apps/web/src/chat/commands/slack-ephemerals.ts` (`showEphemeral`).

### Previews without a profile resolve the bot

Some apps, Giphy among them, send previews without their profile; Slack's client looks the bot up, so `unprofiledBot` does too. Applies to `apps/desktop/src/main/slack/live/slack-ephemerals.ts` (`unprofiledBot`).

### Slash command replies appear as Slackbot

Slack's own commands answer inline with mrkdwn and read as Slackbot, as in Slack, so `slackbotReply` does the same. Applies to `apps/desktop/src/main/slack/live/slack-ephemerals.ts` (`slackbotReply`).

### Button presses send back the button's label

Slack wants the pressed button's label back, so `labelOf` reads it from the message's own blocks. Applies to `apps/web/src/chat/commands/slack-commands.ts` (`labelOf`).

### Messages the server never stores press through the provider

Messages the server never stores, such as Slack's private replies, press their buttons through the provider directly rather than the server, via `AppPressContext`. Applies to `apps/web/src/components/chat/blocks/block-actions.tsx` (`AppPressContext`).
