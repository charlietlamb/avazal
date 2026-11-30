import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { ChatReadApi } from "../api/chat/read";
import { ChatSearchApi } from "../api/chat/search";
import { ChatSavedApi } from "../api/chat/surfaces";
import { ChatWorkspacesApi } from "../api/chat/workspaces";
import { ChatWriteApi } from "../api/chat/write";
import { SidebarRow, SidebarScope } from "../chat/api/read";
import { MessageHit, SearchParams, SearchSort } from "../chat/api/search";
import { WorkspaceConnection } from "../chat/api/workspaces";
import { Member } from "../chat/chat";
import { ChatWorkspaceId, ConversationId, ExternalId } from "../chat/ids";
import { ChatMessage } from "../chat/messages/message";
import { RichText } from "../chat/messages/rich-text";
import { AgentAuthentication } from "./agent-authentication";
import { endpointOf, rpcFrom, rpcList } from "./rpc";

const ConversationRef = Schema.Struct({ conversationId: ConversationId });
const MessageRef = Schema.Struct({
  ...ConversationRef.fields,
  messageId: ExternalId,
});

export const MessageBody = Schema.Struct({
  text: Schema.optional(Schema.NonEmptyString).annotations({
    description: "Plain text. Use this or content.",
  }),
  content: Schema.optional(RichText).annotations({
    description: "Rich text blocks. Use this or text.",
  }),
});

const hasBody = (body: {
  readonly text?: string;
  readonly content?: RichText;
}) => body.text !== undefined || body.content !== undefined;

const withBody = <
  A extends { readonly text?: string; readonly content?: RichText },
  I,
  R,
>(
  schema: Schema.Schema<A, I, R>
) =>
  schema.pipe(
    Schema.filter(hasBody, { message: () => "Pass text or content" })
  );

export class PublicWorkspacesApi extends HttpApiGroup.make("workspaces")
  .add(
    rpcList("workspaces", "list", endpointOf(ChatWorkspacesApi, "list"), {
      scope: "chat:read",
      risk: "read",
      summary: "List connected chat workspaces",
      description:
        "Slack workspaces connected to Avazal, with their ids, ordered by name.",
      item: WorkspaceConnection,
    })
  )
  .middleware(AgentAuthentication) {}

export class PublicConversationsApi extends HttpApiGroup.make("conversations")
  .add(
    rpcList("conversations", "list", endpointOf(ChatReadApi, "sidebar"), {
      scope: "chat:read",
      risk: "read",
      summary: "List channels and DMs",
      description:
        "Channels and direct messages in a workspace with unread state, most recently active first.",
      item: SidebarRow,
      filters: {
        workspaceId: ChatWorkspaceId,
        scope: Schema.optional(SidebarScope),
      },
    })
  )
  .add(
    rpcFrom("conversations", "get", endpointOf(ChatReadApi, "conversation"), {
      scope: "chat:read",
      risk: "read",
      summary: "Read a channel or DM",
    }).setPayload(ConversationRef)
  )
  .middleware(AgentAuthentication) {}

export class PublicMessagesApi extends HttpApiGroup.make("messages")
  .add(
    rpcList("messages", "list", endpointOf(ChatReadApi, "messages"), {
      scope: "chat:read",
      risk: "read",
      summary: "List messages in a conversation",
      description:
        "Newest message first; each next page goes further back in time. Thread replies are read with messages_replies.",
      item: ChatMessage,
      filters: ConversationRef.fields,
      extra: { members: Schema.Array(Member) },
    })
  )
  .add(
    rpcList("messages", "replies", endpointOf(ChatReadApi, "replies"), {
      scope: "chat:read",
      risk: "read",
      summary: "Read a message's thread replies",
      description: "The thread root, then its replies oldest first.",
      item: ChatMessage,
      filters: MessageRef.fields,
      extra: { root: ChatMessage, members: Schema.Array(Member) },
    })
  )
  .add(
    rpcList("messages", "search", endpointOf(ChatSearchApi, "search"), {
      scope: "chat:read",
      risk: "read",
      summary: "Search chat messages",
      description:
        "Search messages in channels, or only DMs, in a workspace. Use conversations_list for channels and contacts_search for people.",
      item: MessageHit,
      filters: {
        ...SearchParams.fields,
        type: Schema.optional(Schema.Literal("messages", "dms")),
        threads: Schema.optional(Schema.Boolean),
        sort: Schema.optional(SearchSort),
      },
      extra: { members: Schema.Array(Member) },
    })
  )
  .add(
    rpcFrom("messages", "send", endpointOf(ChatWriteApi, "send"), {
      scope: "chat:write",
      risk: "outward",
      summary: "Post a message",
      description:
        "Posts to a channel or DM as you. Set threadRootId to reply in a thread.",
    }).setPayload(
      withBody(
        Schema.Struct({
          ...ConversationRef.fields,
          ...MessageBody.fields,
          threadRootId: Schema.optional(ExternalId),
          broadcast: Schema.optional(Schema.Boolean),
        })
      )
    )
  )
  .add(
    rpcFrom("messages", "draft", endpointOf(ChatSavedApi, "saveDraft"), {
      scope: "chat:write",
      risk: "inApp",
      summary: "Save a draft reply",
      description:
        "Saves a draft in the composer of a channel, DM or thread for a person to review and send. Nothing is posted. Set threadRootId to draft a thread reply.",
    }).setPayload(
      withBody(
        Schema.Struct({
          ...ConversationRef.fields,
          ...MessageBody.fields,
          threadRootId: Schema.optional(ExternalId),
        })
      )
    )
  )
  .add(
    rpcFrom("messages", "edit", endpointOf(ChatWriteApi, "edit"), {
      scope: "chat:write",
      risk: "outward",
      summary: "Edit a message you posted",
    }).setPayload(
      withBody(Schema.Struct({ ...MessageRef.fields, ...MessageBody.fields }))
    )
  )
  .add(
    rpcFrom("messages", "react", endpointOf(ChatWriteApi, "react"), {
      scope: "chat:write",
      risk: "outward",
      summary: "Add an emoji reaction",
      description: "emoji is the Slack short name without colons, e.g. eyes.",
    }).setPayload(
      Schema.Struct({ ...MessageRef.fields, emoji: Schema.NonEmptyString })
    )
  )
  .middleware(AgentAuthentication) {}
