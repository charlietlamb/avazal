# 0003. Slack saved items, lists and canvas comments

Status: Accepted

## Context

Slack's saved items, tasks, lists and canvas comments are exposed through private, inconsistently shaped endpoints. Its public API has no view writes, and its list and comment data follows conventions that were found by probing rather than documented.

## Decisions

### Archived sits on top of completed

Slack keeps archived on top of completed, so leaving archived takes an unarchive first (`MARKS`), and archiving sets `date_due` to 1. Only a real time is a reminder, so `savedRemindAt` ignores `date_due` of 1. The fake mirrors both behaviours. Treating `date_due` 1 as a reminder invents a 1970 reminder on every archived item. Applies to `apps/desktop/src/main/slack/bridge/personal-handlers.ts` (`MARKS`), `apps/desktop/src/main/slack/slack-fake.ts` (`savedWire`) and `apps/desktop/src/main/slack/views/slack-saved.ts` (`savedRemindAt`).

### Saved items are read under each filter

No single filter lists everything: completed and archived items only appear under their own, so `FILTERS` queries `saved`, `completed` and `archived` separately. Applies to `apps/desktop/src/main/slack/views/slack-saved.ts` (`FILTERS`).

### Task order follows Slack's positions

Slack shows rows by the view's position, then the list's, low to high; rows without one keep the API's order after them. `bySlackPosition` reproduces this so the list matches Slack. Applies to `apps/web/src/tasks/task-order.ts` (`bySlackPosition`).

### View filters and saved shape

The open view carries its Slack filters as chips; other tabs count with their own Slack filters plus what was added here. `withSavedShape` returns Slack's view after a save, so the tab reads the saved view before the list refetches. Applies to `apps/web/src/tasks/views/apply-view.ts` (`added`) and `apps/web/src/tasks/views/list-views.ts` (`withSavedShape`).

### List views are written through the desktop bridge

Slack's own client keeps views with `lists.views.*`, and the public API has no view writes, so `WriteListView` goes through the desktop session. A list record or canvas section thread is read from the comment channel named after the file (`ReadListComments`). Applies to `apps/desktop/src/main/slack/bridge/list-handlers.ts` (`WriteListView`, `ReadListComments`).

### List and canvas comments live in a file-named conversation

Slack keeps a list's or canvas's comments in a conversation named after the file, one Slackbot root per thread (`threadsIn`). Slack's editor reads `Qpc:<section>` with the block's text to start that block's thread (`sectionThreadRoot`). The fake keeps both so tests exercise the real shape. Applies to `packages/fakes/src/slack/workspace/file-comments.ts` (`threadsIn`, `sectionThreadRoot`).

### Comment anchors match on letters and digits

Slack's comment root carries the section's mrkdwn text; letters and digits are what it shares with the rendered block, so `anchorKey` reduces text to those. Applies to `apps/web/src/documents/canvas/comments/comment-anchors.ts` (`anchorKey`).

### List item positions follow the API order, not numeric order

Real Slack returned items 472, 475, 471, 470, 474, 473 for positions 470–475. `API_ORDER` and `inApiOrder` reproduce that in the fake. Applies to `packages/fakes/src/slack/lists/list-items.ts` (`API_ORDER`, `inApiOrder`).

### Saved items fetched as thread roots

Fetching the message as a thread root also stores a top-level message, so saved-item import fetches missing messages that way. Applies to `packages/chat-sync/src/services/imports/chat-slack-saved.ts` (the `Effect.forEach` over `missing`).
