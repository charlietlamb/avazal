# Removing Slack handoffs

29 October 2026 · baseline `9c8bbd3d` (main pulled into `fix/tab-alignment`).

Use OAuth where supported; investigate a local browser-session bridge for the remaining operations. Browser probes establish individual Slack contracts, **not a working Avazal bridge**. Detailed requests, results and cleanup are in [browser evidence](slack-browser-evidence.md). Huddles/calls remain excluded.

## Canvas changes the baseline

Canvas is implemented on main and stays with the existing Files workstream. Do not build a second canvas editor or browser adapter.

- Files and channel canvases resolve to one document identity and editor. Reuse `apps/server/src/document-source-identity.ts` and `apps/web/src/documents/canvas/connected-canvas-document.tsx` when linking saved files, tabs or template results.
- `packages/slack/src/canvas/canvas-source.ts` already reads through `files.info` / `canvases.getContent`, plans changes, writes through `canvases.edit` and verifies readback. Its content restrictions are explicit in `canvas-contract.ts`; unsupported Markdown must remain intact.
- `packages/documents` owns encrypted immutable revisions, private drafts, conflict snapshots and durable publish operations. Follow its ownership, reconciliation and ambiguous-result rules for new mutations; do not route unrelated chat operations through document storage.
- Slack has no conditional canvas write. Whole-document replacement can race a remote edit after preflight; uncertain appends must not be replayed. Retain snapshots and drafts for recovery.
- Sharing, comments, unlink/reconnect and other unfinished canvas features remain in that workstream. A channel-tab removal must not delete its underlying document.

The existing [canvas validation record](files-sync-validation.md) includes live publish/readback and conflict evidence. This update inspected the implementation; it did not rerun those tests or redeploy the apps.

## Delivery plan

| Order | Work | Evidence and completion gate |
|---|---|---|
| 1 | Capabilities and truthful outcomes | Replace provider-wide assumptions with account/resource/operation availability: supported, scope missing, session required, forbidden. Existing own-app card updates are not proof that a business action executed. |
| 2 | Public API features | Implement profile photos, list/item CRUD and people fields, metadata/sharing, user groups, internal invitations, Slack Connect, featured workflows and app-owned schedules. Verify granted scopes, role and plan; round-trip each operation. |
| 3 | Browser bridge proof | First authenticate the correct workspace/user, discover historical threads, then mute/read back/restore. Prove expiry, Chrome closed, relaunch, account switching and response loss before depending on this transport. |
| 4 | Personal Slack state | Mute and timezone-auto patches worked in Chrome. Historical thread discovery, saved-file lifecycle and native draft scheduling/cancellation also worked. Implement these first; separately prove thread writes, reminders, draft listing, pagination and concurrent edits. |
| 5 | Lists, tabs and templates | Files tab add/remove, text-column creation and saved board-view creation worked. List comments expose a backing conversation/root timestamp. Prove schema/view updates/deletion, all field types, OAuth comment access, other tab types/order/default and template partial failures. Reuse existing canvas identity wherever referenced. |
| 6 | Third-party interactions | Requires a controlled app fixture: buttons, dynamic options, validation, nested modals, asynchronous/ephemeral results, App Home, shortcuts, slash commands and workflow forms. Verify the underlying action executes once. Work Objects and other agents’ Code views need fixtures too. |
| 7 | Remaining settings and administration | Custom emoji upload/alias/rename/delete, notification schedules, group-DM membership/history/conversion, workspace/external-DM invitations and channel posting rights/privacy/delete/moves still need write proofs. Visible dialogs alone do not establish support. |
| 8 | Rendering and realtime | Extend block/control fixtures, supported video embeds and complete provider search. Presence/socket frames and outbound typing were observed; independent bootstrap, incoming typing, reconnect and missed-event recovery remain unproven. |

Public API work can proceed while the bridge is investigated. Ship verified operations separately, not as one large parity release.

## Engineering decisions

**Public routes.** Extend existing Slack adapters and `packages/chat/src/ports/chat-provider.ts` narrowly. Routes include [profile photos](https://docs.slack.dev/reference/methods/users.setPhoto/), [lists](https://docs.slack.dev/reference/methods/slackLists.create/), [user groups](https://docs.slack.dev/reference/methods/usergroups.create/), [Slack Connect](https://docs.slack.dev/apis/slack-connect/using-slack-connect-api-methods/), [featured workflows](https://docs.slack.dev/reference/methods/workflows.featured.add/) and [app schedules](https://docs.slack.dev/messaging/sending-and-scheduling-messages/). Declaring scopes does not grant them to existing installations. Connect approval requires its own eligible token/role. Browser sessions cannot bypass permissions or paid-plan restrictions.

**Session boundary.** Spike an opt-in Chrome extension with native messaging. Keep credentials in the browser; expose named, schema-validated operations through desktop IPC, bound to workspace/user/request IDs. No arbitrary fetch or JavaScript interface. OAuth features remain usable when the bridge disconnects. Independent authentication and third-party interaction delivery are the two largest outstanding feasibility gates.

**State ownership.** Extend `chat-later.ts` beyond message-only targets to represent files; preserve existing Avazal-only saves. Distinguish Avazal schedules, public app schedules and Slack-native `Dr…` drafts. Only their owning transport edits/cancels them. Preserve blocks, attachments, destinations and local dirty state; observed draft timestamps are not proven conflict protection. Never switch schedulers after an ambiguous timeout.

**Synchronization.** Checkpoint thread subscriptions separately from history and merge read positions monotonically. Patch individual preferences. Keep list schema, item values and saved views separate; preserve configuration not exposed by our UI. Resolve comment conversation IDs from responses, never infer them from file IDs. Reuse document source-access checks for document targets.

**Interaction safety.** URL actions stay links. Third-party controls require Slack’s [owning-app interaction lifecycle](https://docs.slack.dev/interactivity/handling-user-interaction/), not fabricated callbacks or a card rewrite. Every mutation needs readback, a definitive rejection path and an explicit unresolved state when delivery is uncertain. Do not blindly retry non-idempotent actions.

## Release gate

For each operation record its route, scopes, role/plan, transport, successful round trip and remaining limitations. Remove its handoff only after:

- Slack → Avazal → Slack agrees after reload, including deletion/revocation and pagination.
- Concurrent edits, duplicate submissions, lost responses and out-of-order events preserve data without duplicate side effects.
- Expired sessions, workspace switching, missing permissions and disconnect/reconnect behave correctly.
- Malformed/large payloads and unsupported siblings retain supported content; unavailable controls explain the actual restriction.
- UI follows the existing Paper designs and components. Native QA runs separately from the user’s working desktop.

Broader Slack AI parity and personal sidebar customization are outside this fallback plan. Keep legitimate external destinations, such as opening a GitHub PR, as links.
