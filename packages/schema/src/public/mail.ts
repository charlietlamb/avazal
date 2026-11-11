import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import {
  ComposeCreate,
  ComposeDraft,
  ComposeDraftId,
  ComposeFields,
  Folder,
  InboxTab,
  ReplyRequest,
  SmartLabel,
  SmartLabelId,
  ThreadAction,
  ThreadRow,
} from "../mail/ai";
import { ComposeApi } from "../mail/api/compose";
import { DraftsApi } from "../mail/api/drafts";
import { InboxApi } from "../mail/api/inbox";
import { LabelsApi } from "../mail/api/labels";
import { SendOptions } from "../mail/sending/outbox";
import { AgentAuthentication } from "./agent-authentication";
import { endpointOf, rpcFrom, rpcList } from "./rpc";

const ThreadRef = Schema.Struct({ threadId: Schema.String });
const DraftRef = Schema.Struct({ draftId: ComposeDraftId });

export class PublicThreadsApi extends HttpApiGroup.make("threads")
  .add(
    rpcList("threads", "list", endpointOf(InboxApi, "threads"), {
      scope: "mail:read",
      summary: "List inbox threads",
      description:
        "Threads in the shared inbox, newest message first. Filter by tab, smart label or folder.",
      item: ThreadRow,
      filters: {
        tab: Schema.optional(InboxTab),
        label: Schema.optional(SmartLabelId),
        folder: Schema.optional(Folder),
      },
    })
  )
  .add(
    rpcFrom("threads", "get", endpointOf(InboxApi, "thread"), {
      scope: "mail:read",
      summary: "Read a thread",
      description:
        "Every message in a thread, plus its classification and any reply draft Avazal prepared.",
    }).setPayload(ThreadRef)
  )
  .add(
    rpcFrom("threads", "update", endpointOf(InboxApi, "act"), {
      scope: "mail:write",
      summary: "Archive, unarchive or mark a thread read, unread or not spam",
    }).setPayload(Schema.Struct({ ...ThreadRef.fields, action: ThreadAction }))
  )
  .add(
    rpcFrom("threads", "draft_reply", endpointOf(DraftsApi, "request"), {
      scope: "mail:write",
      summary: "Ask Avazal to draft a reply",
      description:
        "Starts drafting in the background. Read the thread again to get the draft and its draftId.",
    }).setPayload(ThreadRef)
  )
  .add(
    rpcFrom("threads", "reply", endpointOf(DraftsApi, "reply"), {
      scope: "mail:send",
      summary: "Send a reply",
      description:
        "Sends a reply from a draft. Set sendAt to schedule it. If the send needs confirmation, the error lists what to acknowledge.",
    }).setPayload(
      Schema.Struct({ ...ThreadRef.fields, ...ReplyRequest.fields })
    )
  )
  .middleware(AgentAuthentication) {}

export class PublicDraftsApi extends HttpApiGroup.make("drafts")
  .add(
    rpcList("drafts", "list", endpointOf(ComposeApi, "list"), {
      scope: "mail:read",
      summary: "List new-message drafts",
      description: "Most recently edited first.",
      item: ComposeDraft,
    })
  )
  .add(
    rpcFrom("drafts", "get", endpointOf(ComposeApi, "get"), {
      scope: "mail:read",
      summary: "Read a new-message draft",
    }).setPayload(DraftRef)
  )
  .add(
    rpcFrom("drafts", "create", endpointOf(ComposeApi, "create"), {
      scope: "mail:write",
      summary: "Start a new email",
    }).setPayload(ComposeCreate)
  )
  .add(
    rpcFrom("drafts", "update", endpointOf(ComposeApi, "save"), {
      scope: "mail:write",
      summary: "Save a new-message draft",
    }).setPayload(
      Schema.Struct({ ...DraftRef.fields, ...ComposeFields.fields })
    )
  )
  .add(
    rpcFrom("drafts", "send", endpointOf(ComposeApi, "send"), {
      scope: "mail:send",
      summary: "Send a new-message draft",
      description: "Set sendAt to schedule it instead of sending now.",
    }).setPayload(Schema.Struct({ ...DraftRef.fields, ...SendOptions.fields }))
  )
  .middleware(AgentAuthentication) {}

export class PublicLabelsApi extends HttpApiGroup.make("labels")
  .add(
    rpcList("labels", "list", endpointOf(LabelsApi, "list"), {
      scope: "mail:read",
      summary: "List smart labels",
      description: "Ordered by name.",
      item: SmartLabel,
    })
  )
  .middleware(AgentAuthentication) {}
