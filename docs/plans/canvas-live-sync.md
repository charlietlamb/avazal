# Canvas live sync

Status: PR 1 built on 5 November 2026: block-level auto-sync, live Slack refresh, sync status, Slack people, Editing in Slack and Restore. PR 2 (Yjs, Avazal carets and presence) is next. The original research follows. For current refresh behavior, see [Canvas loading](../development/canvas-loading.md).

Goal: remove "Publish to Slack". Edits in Avazal reach Slack on their own, edits in Slack reach Avazal within seconds, and people can see who else is working in a canvas.

## Baseline before PR 1

| Piece | Where | Behaviour |
| - | - | - |
| Storage | `packages/documents`, `content-store.ts` | Each revision's Markdown is a sealed S3 object (`org:` key, AAD `document_content:<key>`). Postgres holds ids, revision pointers, drafts, bindings and the operation journal. Only `file_nodes.name` is a sealed column. |
| Editing | `use-document-form.ts` | Milkdown editor. Saves a draft 600ms after typing stops. Drafts are private to their author (`document_drafts`, one per document and author, with generation numbers). |
| Publish | `use-document-publish.ts`, `document-sync-status.tsx` | Runs only when you press "Publish to Slack". It queues a durable operation. The worker re-reads Slack, refuses if Slack differs from the draft's base, sends one whole-document `canvases.edit replace`, then reads Slack back to verify. |
| Status | `document-sync-status.tsx` | "Synced with Slack" when there is no draft and the editor matches the head. Any saved draft shows "Not published to Slack" and the brand button. |
| Inbound | `document-worker.ts`, `sync-repository.ts` | The server refreshes every bound canvas every 30s. The open browser also polls. `file_change` webhooks reach `ChatIngest` but only refresh chat file metadata. `DocumentSync.refreshSource` exists, but only tests call it. |
| Realtime hub | `chat-hints.ts`, `hint-stream.ts` | Server-Sent Events backed by Postgres `LISTEN/NOTIFY`, so it works across instances. Payloads carry ids only. Clients talk back only through HTTP POSTs (heartbeat, typing, read). |
| Desktop `persist:slack` | `apps/desktop/src/main/slack/*` | Holds the `xoxc` token and `d` cookie. Blocks Slack's websocket and makes no `files.*` or `canvases.*` calls. |
| Hosting | `infra/deploy-server.sh` | AWS App Runner. It serves SSE but not WebSockets. |

The design spec (`conversation-spec.md`, "Automatic publishing", 29 October) already says connected canvases sync on their own. Commit `5a5dd5a` on 1 November brought back the explicit Publish step, along with tests asserting that "nothing reaches Slack until Publish". The likely reason is that the only write path replaces the whole document. That overwrites anything someone changed in Slack between the check and the write, and it rewrites content Avazal can't represent.

### Why "PRD: Contracts" and "Approvals" differ

The difference is per user. "PRD: Contracts" has a saved Avazal draft from an earlier edit, even if that was just ticking a checkbox. The draft was never published, so it shows "Not published". "Approvals" has no draft, so it shows "Synced". Opening a canvas never creates a draft: the editor only emits changes while it has focus and the document changed. The draft is also invisible to teammates, because drafts are private to their author. (`#team` is not in the test workspace, so this comes from the code, not from Charlie's rows.)

## What real Slack does (avazal.slack.com, 4 November)

All probes used a throwaway canvas created and deleted by Parity Tester through the Avazal Dev app. The channel canvas was opened read-only.

| Question | Result | Path |
| - | - | - |
| Can the browser session token write canvases? | No. `canvases.create` with `xoxc` returns `not_allowed_token_type`. Writes need the OAuth user token we already store. | Official |
| Read with block ids | `canvases.getContent content_type=html` returns every `h1`–`h3`, `p`, `ul` and `li` with a stable id (`temp:C:<thread><block>`). The Markdown export has no ids. Around 200ms. | Official |
| Block lookup | `canvases.sections.lookup contains_text` returns paragraph and list-item ids, not just headings. | Official |
| Replace one paragraph or heading | Works. The block keeps its id. Edit takes 0.5–1.0s, and readback is consistent immediately. | Official |
| `insert_after` / `delete` on a block | Work. A new paragraph gets a new id. | Official |
| Replace one list item | Unsafe. The item gets a new id and moves to the end of the list. `insert_after` on a list item starts a separate list. | Official |
| Replace a whole list (`ul` id) | Works, in about 1.2s. List edits must target the whole list. | Official |
| Several changes per call | No. Two changes return `invalid_arguments`, so it's one change per call. | Official |
| Rate limit | 60 sequential block edits in 43s with no 429s. Documented as Tier 3. | Official |
| Change nudge | `file_change` with the editor's `user_id` arrived about 0.3s after the edit was acknowledged. The production manifest already subscribes to the user event `file_change`. | Official (Events API). Timing was measured on the client gateway; webhooks can't reach this cloud session. |
| Version nudge | After `temp_channel_sub` on the canvas, the gateway pushes `document_update` (protobuf: thread id, new and previous sequence numbers, actor session) about 0.25s after an edit. It carries no content. | Internal, browser session |
| Live cursors and presence | The canvas editor sends `document_change` over `wss-primary` with plain JSON `user` and `channel` and a protobuf payload holding the selection's block id twice (anchor and focus). Opening a canvas pushes `file_opened` with the viewer. | Internal, browser session, same risk class as Slack typing in #144 |
| Content push | None found. Slack's own client fetches content after the nudge (`canvas/-/load-data`). | Internal |

## Options

| | A. Slack is the source of truth, block-level auto-sync | B. Yjs CRDT in Avazal, Slack as a mirror | C. Slack's internal canvas protocol |
| - | - | - | - |
| Avazal to Slack | Debounced block diff, one `canvases.edit` per changed block | Same mirror as A | Write ops over the gateway |
| Slack to Avazal | `file_change` refreshes the canvas within about 1–3s and pushes over SSE; remote blocks merge into the editor | Slack changes become Y updates | Live |
| Avazal-to-Avazal co-editing | Paragraph-level: last writer wins per block, about 1–2s | Character-level, true real time | n/a |
| Cursors | Avazal users get real carets over the existing hub. Slack users show as "Jim in Slack" on the block they're editing. | Same | Real carets both ways |
| New infra | None | A sync transport (App Runner has no WebSockets, so SSE + POST, or a new service), sealed Y update storage, Milkdown collab plugin | Desktop gateway socket |
| Risk | Medium: list edits and Slack's Markdown normalisation | High: a second source of truth, a Markdown ⇄ Y ⇄ Slack mapping, a migration | High: undocumented protobuf, can break without notice |
| Effort | About 1–2 weeks | About 4–6 weeks on top of A | Unbounded |

### Recommended: A, with presence over the existing hub

1. **No drafts in the UI.** Every save is an immutable sealed revision, and the per-author draft becomes a short-lived "pending" state. The journal and idempotency keys stay. The status is one quiet icon: Syncing…, Synced, or Offline · saved here. Pausing for a conflict or reconnect is the only state with an action.
2. **Block-level writes.** When it reads a canvas, the server keeps the block-id map from `getContent html` next to the revision (ids only, unsealed). On sync it diffs base and local by block and sends replace, `insert_after` or delete per changed block, and replaces lists as a whole. The precondition becomes per block: re-read the html and compare only the blocks being touched. Edits in Slack to other blocks merge instead of conflicting. Anything it can't map falls back to today's conflict path, never to a whole-document replace.
3. **Cadence.** Sync 1.5s after typing stops, at least every 5s while typing continues, at most one edit run in flight per canvas, with later edits folded into the next run.
4. **Inbound.** Route `file_change` for bound canvases to `DocumentSync.refreshSource`, coalescing over 750ms. Notify a document hint over the existing `Changed` signal. The editor applies remote block changes as ProseMirror transactions to blocks the user isn't typing in, so the buffer is never replaced. The 30s poll stays as a repair path.
5. **Presence.** Add a `DocumentPresence { documentId, memberId, blockId, offset }` signal on the hub, modelled on Typing: POST at most 4 per second, audience limited to members who can read the canvas, ids and offsets only, no text. It gives a facepile in the header and coloured carets for Avazal users. For Slack users, `file_change.user_id` marks the edited block "Jim · editing in Slack" for a few seconds.
6. **Never lose edits.** Every local save and every observed remote state is a revision. A paragraph overwritten by a concurrent edit stays in history and shows a toast with Restore. If Avazal goes offline it keeps the buffer, says "Offline · saved here", and syncs on reconnect through the same block merge.
7. **Encryption.** Content stays in sealed S3 revisions. Signals, block maps and presence carry ids and offsets only, as `docs/plans/encryption.md` requires for events.

Move to B only if teammates often type in the same paragraph in Avazal at the same moment. A's block model and presence carry over to B unchanged.

## Decisions, 4 November

| Question | Answer |
| - | - |
| Source of truth | Yjs in Avazal, with Slack as a mirror. |
| Transport | SSE and POST on the existing hub. Yjs updates are sealed in Postgres and signalled by id. No new service. |
| Slack's internal protocol | Official paths only for now. "Editing in Slack" markers come from `file_change.user_id`. |
| Existing unpublished drafts | Sync on next open, merged paragraph by paragraph. Real conflicts go to Sync paused. |
| Same-paragraph conflicts | The last edit wins. The other version stays in history, with a Restore toast. |
| Rollout | Two PRs. PR 1 removes Publish, adds block-level auto-sync to Slack, live Slack-to-Avazal refresh and "editing in Slack" markers. PR 2 adds Yjs co-editing and Avazal cursors on top of the same Slack mirror. |

## Questions asked

1. Source of truth: A (Slack, block sync) now, B later only if needed? Recommended: yes.
2. Slack's internal canvas protocol: use the desktop session read-only for "who's in this canvas" and which block they're on, behind a flag and reusing #144's gateway socket, never for writes? Or official paths only, giving "edited in Slack · just now" highlights but no live Slack presence? Recommended: official only for v1; add internal presence later behind a flag once #144's socket has proven stable.
3. Existing unpublished drafts, like PRD: Contracts: sync them on next open through the block merge, with real conflicts going to the existing Sync paused chooser? Recommended: yes. Alternatives: a one-time prompt, or discard.
4. Same-paragraph conflicts: last writer wins per block, with the other version kept in history and a Restore toast? Recommended: yes. Alternative: pause sync and ask.
5. Cursor scope: real carets for Avazal users only, and block-level "editing in Slack" markers for Slack users? Recommended: yes.
6. Cost: no new services, AWS spend or Slack plan changes. Slack edits run at about one call per changed block per sync.

## Design needed (Paper "Charlie 2" / "Avazal run", not reachable from the cloud)

- Canvas header status: Syncing, Synced and Offline · saved here as a muted icon with a tooltip; the Publish button removed.
- A presence facepile in the canvas header, with Avazal and Slack people told apart by a small Slack mark.
- An Avazal caret and name label, using a neutral token rather than a brand colour.
- The "editing in Slack" block marker, and a fade when a remote change lands.
- The Restore toast for an overwritten paragraph.
