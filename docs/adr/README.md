# Architecture decision records

These records hold the non-obvious decisions (vendor and protocol quirks, invariants, rejected alternatives) that used to live in code comments. Comments are banned by `bun run check:comments`, so when a change needs to explain why, add a decision to the matching record here, or start a new one, instead of writing a comment. See `.agents/skills/delete-comment/SKILL.md` for the sweep workflow.

1. [Slack write confirmation and failure semantics](0001-slack-write-confirmation-and-failure-semantics.md): Slack acks writes it ignores, so read state back and report ambiguous failures.
2. [Slack drafts](0002-slack-drafts.md): millisecond stamps, single-page listing, races, and who owns a draft.
3. [Slack saved items, lists and canvas comments](0003-slack-saved-items-lists-and-canvas-comments.md): saved filters, archived versus completed, list views and file-named comment threads.
4. [Slack ephemeral messages and live socket](0004-slack-ephemeral-messages-and-live-socket.md): private messages only arrive over the live socket and press buttons through the provider.
5. [Slack agents and bot members](0005-slack-agents-and-bot-members.md): which bots Slack shows as agents is known only to the desktop session.
6. [Slack files, links and reactions](0006-slack-files-links-and-reactions.md): authenticated file URLs, file stubs, deep-link hand-off and custom emoji.
7. [Slack history backfill and sync semantics](0007-slack-history-backfill-and-sync-semantics.md): bounded thread fetches, mute lists and unread counting.
8. [Chat stream virtualisation and scroll anchoring](0008-chat-stream-virtualisation-and-scroll-anchoring.md): keeping the virtualizer, bottom pinning and scrollbar drags from fighting.
9. [Media loading and avatars](0009-media-loading-and-avatars.md): thumbnails, eager loading in virtual rows, retries and avatar fallbacks.
10. [Pane layout, room and persistence](0010-pane-layout-room-and-persistence.md): flex weights, pane caps, narrow windows and saved layouts.
11. [Pane and tab movement, pane header and desktop commands](0011-pane-and-tab-movement-header-and-commands.md): ordering of moves, shared header bars and focus-gated menu commands.
12. [Mail sending and email frame](0012-mail-sending-and-email-frame.md): retried sends, draft moves, sender names and email iframe measurement.
13. [Device cache persistence](0013-device-cache-persistence.md): restoring decoded queries without losing them to revert or gc rules.
14. [Web deploy, proxy and browser limits](0014-web-deploy-proxy-and-browser-limits.md): CDN rewrites, dev image proxy, keepalive size and shared connections.
15. [Chat client list and preference state](0015-chat-client-list-and-preference-state.md): notification lists, failure display, stored preferences and sidebar resync.
16. [Desktop (Electron) media and uploads](0016-desktop-media-and-uploads.md): the `app://` cache, session identity, direct uploads and progress.
17. [Google Calendar and Gmail sync](0017-google-calendar-and-gmail-sync.md): cursors, bind-parameter limits, idempotent invites and Google error shapes.
18. [Contacts derivation and package boundaries](0018-contacts-derivation-and-package-boundaries.md): what counts as an interaction, restartable cleanup and the calendar port.
19. [Documents storage and access](0019-documents-storage-and-access.md): orphaned revision bodies and one visibility rule.
20. [Public API, MCP and agent authentication](0020-public-api-mcp-and-agent-authentication.md): stateless per-request MCP, origin checks and key minting.
21. [Effect Schema and domain state conventions](0021-effect-schema-and-domain-conventions.md): tolerant decoding, state-machine keys and keyset order.
22. [Auth, database and infrastructure limits](0022-auth-database-and-infrastructure-limits.md): upload memory, pool-bound locks, billing, crypto-shredding and device sessions.
23. [Design tokens and UI component behaviour](0023-design-tokens-and-ui-component-behaviour.md): token parity, logo inversion, table outlines and Base UI test loading.
24. [E2E and browser test harness](0024-e2e-and-browser-test-harness.md): headless Chromium workarounds, in-page probes, fakes and test data limits.
25. [Performance test proxy](0025-perf-test-proxy.md): HTTP/2 proxy and CDP interception that keep Chromium's cache on.
