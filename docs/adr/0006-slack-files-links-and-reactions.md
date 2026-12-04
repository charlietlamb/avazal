# 0006. Slack files, links and reactions

Status: Accepted

## Context

Slack's file URLs are authenticated, its file events sometimes carry only stubs, and its deep links and custom emoji payloads are incomplete. Each needs special handling so files render, links open and reactions show their emoji.

## Decisions

### Slack-hosted files go through the file route

`files.slack.com` needs the Slack token, so the browser cannot load it directly; `slackFileId` extracts the id so the image is served through the file route instead. Applies to `apps/web/src/chat/app-content/slack/slack-blocks.ts` (`slackFileId`).

### An expired file URL arrives as a sign-in page

Slack answers an expired or unauthorised file URL with a redirect to its sign-in page, which arrives as a 200 HTML document. `signInPage` detects it so the fetch fails rather than storing HTML as the file. Applies to `packages/slack/src/provider/files/slack-file-fetch.ts` (`signInPage`).

### File stubs never erase stored file data

Slack's `check_file_info` stub names the file by id and nothing else; `isStub` recognises it so it does not erase what `files.info` or an upload already stored. Applies to `packages/chat/src/repositories/apply/apply-workspace.ts` (`isStub`).

### Deep links hand off to the desktop app only for some pages

`app.slack.com/client` never hands off to the desktop app; `app_redirect`, archives, docs and lists pages do, so `slackLinkOut` builds those. Applies to `packages/schema/src/chat/slack/deep-link.ts` (`slackLinkOut`).

### Custom emoji images come from the message's own reactions

Slack sends no image for a custom emoji in reaction events; partner-only ones resolve only from the message's own reactions, which carry a URL. `imageFollowUps` reads them with `reactions.get`, which reads just that message and is not throttled like `conversations.replies` is for unlisted apps. Applies to `packages/slack/src/mapping/events/reaction-events.ts` (`imageFollowUps`).

### The empty-attachment fallback is dropped

`[no preview available]` is Slack's fallback for attachments with nothing to show; Slack itself hides it, so the mapping does too. Applies to `packages/slack/src/mapping/messages/attachments.ts` (`NO_PREVIEW`).
