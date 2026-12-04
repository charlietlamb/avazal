# 0001. Slack write confirmation and failure semantics

Status: Accepted

## Context

Slack's write endpoints often answer `ok` without applying the change, and a failed call may or may not have reached Slack. Avazal writes through the user's desktop Slack session, so every write has to be verified or reported as uncertain rather than assumed.

## Decisions

### Writes are confirmed by reading state back

Slack often answers ok while ignoring a write, so desktop bridge handlers read the state back and confirm it with `confirmed`, failing with an unconfirmed error otherwise. Removing the read-back reports success for writes Slack silently dropped. Applies to `apps/desktop/src/main/slack/bridge/confirm.ts` (`confirmed`).

### Failures say whether Slack may have applied the change

Definite failures never reached Slack; every other failure may have taken effect, and `SlackUnconfirmed` tells the caller not to assume either way. Treating an ambiguous failure as a clean miss would duplicate or contradict writes that did land. Applies to `apps/desktop/src/main/slack/transport/slack-errors.ts` (`toSlackFailure`) and `packages/schema/src/desktop/slack/slack-failure.ts` (`SlackUnconfirmed`).

### Follows only stick on threads that already have replies

Slack accepts a follow on a reply-less message and then drops it, so `SetFollowing` reads the root back to confirm, the fake mirrors the drop, and the follow button only offers a follow where replies exist. Undoing this shows a followed state Slack never kept. Applies to `apps/desktop/src/main/slack/bridge/personal-handlers.ts` (`SetFollowing`), `apps/desktop/src/main/slack/slack-fake.ts` (`subscribe`) and `apps/web/src/components/chat/threads/thread-follow-button.tsx` (`ThreadFollowButton`).

### Thread read cursors are mirrored through the desktop session

OAuth cannot move Slack's thread read cursor, so reading a thread in Avazal mirrors the cursor through the desktop Slack session. A missed mirror only leaves Slack's own unread badge behind. Applies to `apps/web/src/chat/messages/use-read-mutation.ts` (`mirror`).

### Live scripts post JSON except for form-only methods

The live Slack scripts post JSON except for the methods Slack only reads as a form, and `send` hands back non-ok bodies so a seed can carry on past them. Making `send` throw aborts seeding at the first non-ok body. Applies to `packages/slack/scripts/slack-web-api.ts` (`slackWebApi`).
