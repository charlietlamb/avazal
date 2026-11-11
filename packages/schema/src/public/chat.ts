import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { ChatReadApi, SidebarScope } from "../chat/api/read";
import {
  ChatSearchApi,
  SearchParams,
  SearchSort,
  SearchType,
} from "../chat/api/search";
import { ChatWorkspacesApi } from "../chat/api/workspaces";
import { ChatWriteApi } from "../chat/api/write";
import { ChatWorkspaceId, ConversationId, ExternalId } from "../chat/ids";
import { RichText } from "../chat/messages/rich-text";
import { AgentAuthentication } from "./agent-authentication";
import { endpointOf, rpcFrom } from "./rpc";

const MESSAGE_PAGE_MAX = 200;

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
    rpcFrom("workspaces", "list", endpointOf(ChatWorkspacesApi, "list"), {
      scope: "chat:read",
      summary: "List connected chat workspaces",
      description: "Slack workspaces connected to Avazal, with their ids.",
    })
  )
  .middleware(AgentAuthentication) {}

export class PublicConversationsApi extends HttpApiGroup.make("conversations")
  .add(
    rpcFrom("conversations", "list", endpointOf(ChatReadApi, "sidebar"), {
      scope: "chat:read",
      summary: "List channels and DMs",
      description:
        "Every channel and direct message in a workspace, grouped into sidebar sections, with unread state.",
    }).setPayload(
      Schema.Struct({
        workspaceId: ChatWorkspaceId,
        scope: Schema.optional(SidebarScope),
      })
    )
  )
  .add(
    rpcFrom("conversations", "get", endpointOf(ChatReadApi, "conversation"), {
      scope: "chat:read",
      summary: "Read a channel or DM",
    }).setPayload(ConversationRef)
  )
  .middleware(AgentAuthentication) {}

export class PublicMessagesApi extends HttpApiGroup.make("messages")
  .add(
    rpcFrom("messages", "list", endpointOf(ChatReadApi, "messages"), {
      scope: "chat:read",
      summary: "List messages in a conversation",
      description:
        "Newest page by default. Pass before or after a message id to page, or around to centre on one.",
    }).setPayload(
      Schema.Struct({
        ...ConversationRef.fields,
        before: Schema.optional(ExternalId),
        after: Schema.optional(ExternalId),
        around: Schema.optional(ExternalId),
        limit: Schema.optional(
          Schema.Int.pipe(Schema.between(1, MESSAGE_PAGE_MAX))
        ),
      })
    )
  )
  .add(
    rpcFrom("messages", "replies", endpointOf(ChatReadApi, "replies"), {
      scope: "chat:read",
      summary: "Read a message's thread replies",
    }).setPayload(MessageRef)
  )
  .add(
    rpcFrom("messages", "search", endpointOf(ChatSearchApi, "search"), {
      scope: "chat:read",
      summary: "Search chat",
      description:
        "Search messages, DMs, files, people, channels or canvases in a workspace.",
    }).setPayload(
      Schema.Struct({
        ...SearchParams.fields,
        type: Schema.optional(SearchType),
        threads: Schema.optional(Schema.Boolean),
        sort: Schema.optional(SearchSort),
      })
    )
  )
  .add(
    rpcFrom("messages", "send", endpointOf(ChatWriteApi, "send"), {
      scope: "chat:write",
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
    rpcFrom("messages", "edit", endpointOf(ChatWriteApi, "edit"), {
      scope: "chat:write",
      summary: "Edit a message you posted",
    }).setPayload(
      withBody(Schema.Struct({ ...MessageRef.fields, ...MessageBody.fields }))
    )
  )
  .add(
    rpcFrom("messages", "react", endpointOf(ChatWriteApi, "react"), {
      scope: "chat:write",
      summary: "Add an emoji reaction",
      description: "emoji is the Slack short name without colons, e.g. eyes.",
    }).setPayload(
      Schema.Struct({ ...MessageRef.fields, emoji: Schema.NonEmptyString })
    )
  )
  .middleware(AgentAuthentication) {}
