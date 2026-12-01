import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { ChatReadApi } from "../api/chat/read";
import { ChatSavedApi, ChatSurfacesApi } from "../api/chat/surfaces";
import { ChatWriteApi } from "../api/chat/write";
import { FollowedThread } from "../chat/api/read";
import { ScheduledMessage } from "../chat/api/write";
import { Conversation, Member } from "../chat/chat";
import { SlackThreadRootId } from "../chat/ids";
import { ChatDraft } from "../chat/messages/saved";
import { AgentAuthentication } from "./agent-authentication";
import { ConversationRef, WorkspaceRef } from "./chat";
import { PublicMessage } from "./messages";
import { endpointOf, rpcFrom, rpcList } from "./rpc";

const WORKSPACE = "workspaceId comes from workspaces_list.";

const ThreadItem = Schema.Struct({
  ...FollowedThread.fields,
  root: PublicMessage,
  replies: Schema.Array(PublicMessage),
});

export class PublicMessageListsApi extends HttpApiGroup.make("messageLists")
  .add(
    rpcList("messages", "drafts", endpointOf(ChatSavedApi, "drafts"), {
      scope: "chat:read",
      risk: "read",
      summary: "List my unsent drafts",
      description: `Drafts waiting in your composers across a workspace's channels, DMs and threads, most recently edited first. threadRootId is set for a thread reply. ${WORKSPACE}`,
      item: ChatDraft,
      filters: WorkspaceRef.fields,
    })
  )
  .add(
    rpcFrom(
      "messages",
      "discard_draft",
      endpointOf(ChatSavedApi, "deleteDraft"),
      {
        scope: "chat:write",
        risk: "inApp",
        summary: "Discard a draft",
        description:
          "Deletes your unsent draft in a channel or DM, or in one of its threads when threadRootId is set. conversationId and threadRootId come from messages_drafts.",
      }
    ).setPayload(
      Schema.Struct({
        ...ConversationRef.fields,
        threadRootId: Schema.optional(SlackThreadRootId),
      })
    )
  )
  .add(
    rpcList("messages", "scheduled", endpointOf(ChatWriteApi, "scheduled"), {
      scope: "chat:read",
      risk: "read",
      summary: "List my scheduled messages",
      description: `Messages you scheduled to post later in a workspace, soonest first. Cancel one with messages_unschedule. ${WORKSPACE}`,
      item: ScheduledMessage,
      filters: WorkspaceRef.fields,
    })
  )
  .add(
    rpcList("messages", "sent", endpointOf(ChatSurfacesApi, "sent"), {
      scope: "chat:read",
      risk: "read",
      summary: "List messages I sent",
      description: `Messages you posted recently anywhere in a workspace, newest first. ${WORKSPACE}`,
      item: PublicMessage,
      filters: WorkspaceRef.fields,
      extra: { members: Schema.Array(Member) },
    })
  )
  .add(
    rpcList("messages", "threads", endpointOf(ChatReadApi, "threads"), {
      scope: "chat:read",
      risk: "read",
      summary: "List threads I follow",
      description: `Threads you started, replied in or follow, most recently active first, each with its root, latest replies and how many are new to you. ${WORKSPACE}`,
      item: ThreadItem,
      filters: WorkspaceRef.fields,
      extra: { conversations: Schema.Array(Conversation) },
    })
  )
  .middleware(AgentAuthentication) {}
