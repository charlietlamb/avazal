# 0002. Slack drafts

Status: Accepted

## Context

Slack keeps one draft per destination and resolves concurrent edits with millisecond timestamps. Avazal drafts live in its own composer, so mirroring them to and from Slack has to respect Slack's conflict rules without clobbering local data such as uploads.

## Decisions

### Conflict stamps are whole milliseconds, rounded up

Slack wants the draft's last update in milliseconds, and rounding down reads as stale. `clientUpdatedTs` therefore uses `Math.ceil`, and the fake mirrors one draft per destination, millisecond conflict stamps and tombstones that stay listed. Rounding down makes Slack reject our own updates as stale. Applies to `apps/desktop/src/main/slack/views/slack-drafts.ts` (`clientUpdatedTs`) and `apps/desktop/src/main/slack/slack-fake.ts` (`draftCreate`).

### One page of `drafts.list` is everything

`drafts.list` has no cursor and deleted drafts stay listed, so `listDrafts` reads a single page and treats it as the full set. Paging would never terminate meaningfully. Applies to `apps/desktop/src/main/slack/views/slack-drafts.ts` (`listDrafts`).

### Writes tolerate another client racing the same draft

Another client can create, edit or delete the same draft between our list and write, so the `RACED` error set is recognised and handled rather than surfaced as failure. Applies to `apps/desktop/src/main/slack/views/slack-drafts.ts` (`RACED`).

### Updates keep Slack's destination and attachments

A `drafts.update` keeps Slack's destination, including broadcast, and any attached files. Rebuilding the destination from the Avazal draft would drop a thread broadcast or attachments added in Slack. Applies to `apps/desktop/src/main/slack/views/slack-drafts.ts` (the `drafts.update` call).

### Draft writes do not trigger a resync

Draft writes land in Avazal from the composer, so `SetDraft` does not resync on each keystroke burst. Resyncing there is pure waste. Applies to `apps/desktop/src/main/slack/bridge/personal-handlers.ts` (`SetDraft`).

### Null content deletes the Slack draft

In `SetDraft`, null content deletes the Slack draft for the conversation or thread. Applies to `packages/schema/src/desktop/slack/slack-personal-requests.ts` (`SetDraft`).

### A draft becomes Slack-owned only on confirmation

`writeSlackDraft` mirrors a draft's text into Slack through the desktop session. The draft only becomes Slack-owned once Slack confirms, so a failed write never lets an import remove it. Attachments stay in Avazal, so a draft with files but no text clears Slack's copy and stays Avazal-owned. Applies to `apps/web/src/chat/composer/drafts/slack-draft.ts` (`writeSlackDraft`).

### Replacing Slack drafts respects local edits and uploads

`replaceSlack` takes Slack's drafts unless the local one was edited later, and drops Slack-owned drafts Slack no longer lists unless they changed after `readAt`. Avazal-only drafts stay. Slack drafts carry no Avazal uploads, so the upsert leaves local files alone. Applies to `packages/chat/src/repositories/messages/chat-drafts.ts` (`replaceSlack`, the conflict `set`).

### Duplicate destinations keep the newest draft

Slack keeps one draft per destination; if a snapshot repeats one, `newestPerKey` keeps the newest. Applies to `packages/chat-sync/src/services/imports/chat-slack-drafts.ts` (`newestPerKey`).
