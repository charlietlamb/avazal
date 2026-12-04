# 0015. Chat client list and preference state

Status: Accepted

## Context

Client-side lists (notifications, sidebar) are shared between surfaces and keyboard navigation, and stored preferences and orders evolve over time. Queries that stay pending through retries also hide failures.

## Decisions

### The open notification keeps its place once read

Notifications lists only unread threads. The open thread stays in its place once read, rebuilt from the pane's copy, so J / K keep their place. Applies to `apps/web/src/chat/activity/open-thread.ts` (`unreadThreads`).

### Sidebar and main panel share one notifications list

The sidebar list and the main panel read the same list, so folding a group in one changes what J / K step through in the other. Applies to `apps/web/src/chat/activity/use-activity-list.ts` (`useActivityList`).

### A failed query shows its failure until data arrives

A query without data goes back to pending on every refetch (a new observer, an invalidation, a reconnect), and its retries keep it pending for seconds, so while the endpoint keeps failing the view would only ever say it is loading. The first failed attempt shows the failure, and it stays for the same scope until data arrives. Applies to `apps/web/src/chat/data/query-failure.ts` (`useSettledFailure`).

### A stored "all" is the old default

Saving any preference stored the whole object, so a stored "all" is the old default rather than a choice, and `legacyFilterOf` migrates it. Applies to `packages/chat/src/domain/preference-merge.ts` (`legacyFilterOf`).

### A resync keeps the stored order as a subsequence

Conversations imported since the last seed are known now but were skipped then, so the stored list may be a subsequence of the replayed plan; `keptInOrder` keeps stored positions and slots in the new ones. Applies to `packages/chat/src/domain/sidebar/sidebar-resync.ts` (`keptInOrder`).
