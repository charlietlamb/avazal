import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { ComposeApi } from "../api/mail/compose";
import { DraftsApi } from "../api/mail/drafts";
import { InboxApi } from "../api/mail/inbox";
import {
  ComposeCreate,
  ComposeDraft,
  ComposeDraftId,
  ComposeFields,
  DraftEditRequest,
  DraftId,
  Folder,
  InboxTab,
  ReplyRequest,
  ThreadAction,
  ThreadRow,
} from "../mail/ai";
import { ForwardRequest } from "../mail/api/compose";
import { SendOptions } from "../mail/sending/outbox";
import { AgentAuthentication } from "./agent-authentication";
import { endpointOf, rpc, rpcFrom, rpcList } from "./rpc";

const THREAD_ID =
  "threadId is the id from threads_list, or a MailThread result from search_query.";
const REPLY_DRAFT_ID =
  "draftId is draft.id from threads_get (it starts with mdrf_).";
const DRAFT_ID =
  "draftId is the id returned by drafts_create, drafts_list or threads_forward (it starts with mcmp_).";

const ThreadRef = Schema.Struct({
  threadId: Schema.String.annotations({
    description: "An email thread. From threads_list or inbox_next.",
  }),
});
const ReplyDraftRef = Schema.Struct({ draftId: DraftId });
const DraftRef = Schema.Struct({ draftId: ComposeDraftId });

export class PublicThreadsApi extends HttpApiGroup.make("threads")
  .add(
    rpcList("threads", "list", endpointOf(InboxApi, "threads"), {
      scope: "mail:read",
      risk: "read",
      summary: "List email threads",
      description:
        "Lists email threads in your connected mailboxes, newest message first. Set tab to needs_reply, updates or other to see one inbox tab, or folder to drafts for threads with a reply draft. Each item's id is the threadId the other threads_ operations take.",
      item: ThreadRow,
      filters: {
        tab: Schema.optional(InboxTab),
        folder: Schema.optional(Folder),
      },
    })
  )
  .add(
    rpcFrom("threads", "get", endpointOf(InboxApi, "thread"), {
      scope: "mail:read",
      risk: "read",
      summary: "Read an email thread",
      resource: "threads",
      description: `Returns every message in a thread with its text, sender and attachments, plus the reply draft Avazal prepared, if any. ${THREAD_ID} Each message's id is the messageId for threads_forward and attachments_get; draft.id is the draftId for threads_reply and the threads_ draft operations.`,
    }).setPayload(ThreadRef)
  )
  .add(
    rpcFrom("threads", "update", endpointOf(InboxApi, "act"), {
      scope: "mail:write",
      risk: "inApp",
      summary: "Archive, unarchive or mark a thread read or unread",
      description: `Applies action to the thread in your mailbox: archive, unarchive, markRead or markUnread. The change syncs to Gmail. ${THREAD_ID}`,
    }).setPayload(Schema.Struct({ ...ThreadRef.fields, action: ThreadAction }))
  )
  .add(
    rpcFrom("threads", "draft_reply", endpointOf(DraftsApi, "request"), {
      scope: "mail:write",
      risk: "inApp",
      summary: "Ask Avazal to draft a reply",
      description: `Starts Avazal writing a reply draft in the background and returns straight away. ${THREAD_ID} Call threads_get a little later to read the draft and its draftId. Nothing is sent.`,
    }).setPayload(ThreadRef)
  )
  .add(
    rpcFrom("threads", "save_draft", endpointOf(DraftsApi, "edit"), {
      scope: "mail:write",
      risk: "inApp",
      summary: "Edit a reply draft",
      description: `Saves your version of a reply draft's body, and optionally its recipients and attachments. ${REPLY_DRAFT_ID} Attachments come from attachments_upload. Nothing is sent.`,
    }).setPayload(
      Schema.Struct({ ...ReplyDraftRef.fields, ...DraftEditRequest.fields })
    )
  )
  .add(
    rpcFrom("threads", "discard_draft", endpointOf(DraftsApi, "discard"), {
      scope: "mail:write",
      risk: "inApp",
      summary: "Discard a reply draft",
      description: `Throws away the reply draft Avazal prepared for a thread. ${REPLY_DRAFT_ID}`,
    }).setPayload(ReplyDraftRef)
  )
  .add(
    rpcFrom("threads", "keep_draft", endpointOf(DraftsApi, "keep"), {
      scope: "mail:write",
      risk: "inApp",
      summary: "Keep a stale reply draft",
      description: `When a new message arrives after Avazal drafted a reply, the draft's status turns Stale. This keeps the draft as it is and marks it Ready again. ${REPLY_DRAFT_ID} Fails with not found unless the draft is Stale.`,
    }).setPayload(ReplyDraftRef)
  )
  .add(
    rpcFrom("threads", "reply", endpointOf(DraftsApi, "reply"), {
      scope: "mail:send",
      risk: "outward",
      summary: "Send a reply",
      description: `Sends a reply to the thread from its reply draft. ${THREAD_ID} ${REPLY_DRAFT_ID} Pass the final body and recipients, and fill every gap in gapValues by gap id. Set sendAt to schedule it. The result's outboxId undoes or reschedules the send through outbox_cancel and outbox_reschedule until undoUntil.`,
    }).setPayload(
      Schema.Struct({ ...ThreadRef.fields, ...ReplyRequest.fields })
    )
  )
  .add(
    rpc("threads", "forward", {
      scope: "mail:write",
      risk: "inApp",
      summary: "Start forwarding an email",
      description:
        "Creates a new-message draft that forwards one email, with the original quoted and its attachments included. messageId is a message's id from threads_get. timeZone sets how the quoted date reads. Add recipients with drafts_update, then send it with drafts_send.",
    })
      .setPayload(
        Schema.Struct({
          messageId: Schema.String.annotations({
            description: "An email in the thread, from threads_get.",
          }),
          ...ForwardRequest.fields,
        })
      )
      .addSuccess(ComposeDraft)
      .addError(endpointOf(ComposeApi, "forward").errorSchema)
  )
  .middleware(AgentAuthentication) {}

export class PublicDraftsApi extends HttpApiGroup.make("drafts")
  .add(
    rpcList("drafts", "list", endpointOf(ComposeApi, "list"), {
      scope: "mail:read",
      risk: "read",
      summary: "List new-message drafts",
      description:
        "Lists the new emails you have started but not sent, most recently edited first. Reply drafts live on their thread instead; read them with threads_get.",
      item: ComposeDraft,
    })
  )
  .add(
    rpcFrom("drafts", "get", endpointOf(ComposeApi, "get"), {
      scope: "mail:read",
      risk: "read",
      summary: "Read a new-message draft",
      resource: "drafts",
      description: `Returns a new-message draft's sender, recipients, subject, body and attachments. ${DRAFT_ID}`,
    }).setPayload(DraftRef)
  )
  .add(
    rpcFrom("drafts", "create", endpointOf(ComposeApi, "create"), {
      scope: "mail:write",
      risk: "inApp",
      summary: "Start a new email",
      description:
        "Creates a new-message draft and returns it with its id. accountId picks the mailbox to send from (an id from mailboxes_list) and defaults to your primary one; from picks an alias from mailboxes_senders. Attachments come from attachments_upload. Nothing is sent until drafts_send.",
    }).setPayload(ComposeCreate)
  )
  .add(
    rpcFrom("drafts", "update", endpointOf(ComposeApi, "save"), {
      scope: "mail:write",
      risk: "inApp",
      summary: "Save a new-message draft",
      description: `Replaces the draft's recipients, subject, body and attachments with the ones you pass. ${DRAFT_ID}`,
    }).setPayload(
      Schema.Struct({ ...DraftRef.fields, ...ComposeFields.fields })
    )
  )
  .add(
    rpcFrom("drafts", "delete", endpointOf(ComposeApi, "remove"), {
      scope: "mail:write",
      risk: "inApp",
      summary: "Delete a new-message draft",
      description: `Deletes a draft you no longer want to send. ${DRAFT_ID}`,
    }).setPayload(DraftRef)
  )
  .add(
    rpcFrom("drafts", "send", endpointOf(ComposeApi, "send"), {
      scope: "mail:send",
      risk: "outward",
      summary: "Send a new-message draft",
      description: `Sends the draft as it was last saved. ${DRAFT_ID} Set sendAt to schedule it instead of sending now. The result's outboxId undoes or reschedules the send through outbox_cancel and outbox_reschedule until undoUntil.`,
    }).setPayload(Schema.Struct({ ...DraftRef.fields, ...SendOptions.fields }))
  )
  .middleware(AgentAuthentication) {}
