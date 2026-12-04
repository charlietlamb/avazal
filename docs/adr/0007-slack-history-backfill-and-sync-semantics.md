# 0007. Slack history backfill and sync semantics

Status: Accepted

## Context

Slack history is assembled from desktop imports, server-side API fetches and live changes. Each source has gaps and rate limits, so reconciliation has to be bounded per run and each change applied the way Slack itself counts it.

## Decisions

### Late replies are fetched by the server

The desktop import cannot add replies sent after a channel went live, and web-only users have no desktop at all, so the server fetches the thread in `afterThread`. Applies to `packages/chat-sync/src/services/backfill/history-nudge.ts` (`afterThread`).

### Reconcile fetches a bounded number of threads

Replies share the history budget, so each reconcile fetches at most `THREAD_FETCHES_PER_RECONCILE` of the most recently active incomplete threads; later sweeps pick up the rest. Raising it risks starving history fetches. Applies to `packages/chat-sync/src/services/reconcile/reconcile.ts` (`THREAD_FETCHES_PER_RECONCILE`).

### Task comment threads are read through the desktop session

The desktop app reads the thread through its own Slack session, which the unlisted-app throttle does not limit. Applies to `packages/chat-sync/src/services/tasks/task-comments.ts` (`thread`).

### A mute change lists every muted conversation

The change lists every muted conversation, so memberships it leaves out are unmuted. Applies to `packages/chat/src/repositories/apply/apply-conversations.ts` (`setMuted`).

### Joins and leaves are not unread

Slack counts neither joins nor leaves as unread or as channel activity, and the web's new-messages line skips every system message too, so `unreadOf` excludes `kind = 'system'`. Applies to `packages/chat/src/repositories/sidebar/sidebar-unread.ts` (`unreadOf`).
