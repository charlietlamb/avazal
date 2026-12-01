import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { ChatReadApi } from "../api/chat/read";
import { ChatSearchApi } from "../api/chat/search";
import { ChatSavedApi } from "../api/chat/surfaces";
import { ChatWriteApi } from "../api/chat/write";
import { MessageHit, SearchParams, SearchSort } from "../chat/api/search";
import { Member } from "../chat/chat";
import { SlackMessageId, SlackThreadRootId } from "../chat/ids";
import { ChatMessage } from "../chat/messages/message";
import { RichText } from "../chat/messages/rich-text";
import { AgentAuthentication } from "./agent-authentication";
import { ConversationRef } from "./chat";
import { endpointOf, rpc, rpcFrom, rpcList } from "./rpc";

export const MessageRef = Schema.Struct({
  ...ConversationRef.fields,
  messageId: SlackMessageId,
});

export const PublicMessage = Schema.Struct({
  ...ChatMessage.fields,
  markdown: Schema.String.annotations({
    description: "The message content as markdown, with mentions as @name.",
  }),
}).annotations({
  identifier: "PublicMessage",
  description: "A chat message with its content also rendered as markdown.",
});
export type PublicMessage = typeof PublicMessage.Type;

const MessageContext = Schema.Struct({
  message: PublicMessage,
  thread: Schema.NullOr(
    Schema.Struct({
      root: PublicMessage,
      replies: Schema.Array(PublicMessage),
    })
  ).annotations({
    description:
      "The thread the message starts or replies in, oldest reply first. Null when it is not in a thread.",
  }),
  members: Schema.Array(Member),
});
export type MessageContext = typeof MessageContext.Type;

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

export const withBody = <
  A extends { readonly text?: string; readonly content?: RichText },
  I,
  R,
>(
  schema: Schema.Schema<A, I, R>
) =>
  schema.pipe(
    Schema.filter(hasBody, { message: () => "Pass text or content" })
  );

export const Reaction = Schema.Struct({
  ...MessageRef.fields,
  emoji: Schema.NonEmptyString,
});

export class PublicMessagesApi extends HttpApiGroup.make("messages")
  .add(
    rpcList("messages", "list", endpointOf(ChatReadApi, "messages"), {
      scope: "chat:read",
      risk: "read",
      summary: "List messages in a channel or DM",
      description:
        "Messages in a channel or DM, newest first; each next page goes further back in time. Thread replies are not included: read them with messages_replies. conversationId comes from conversations_list.",
      item: PublicMessage,
      filters: ConversationRef.fields,
      extra: { members: Schema.Array(Member) },
    })
  )
  .add(
    rpc("messages", "get", {
      scope: "chat:read",
      risk: "read",
      summary: "Read a message",
      resource: "messages",
      description:
        "One message, with its whole thread when it starts or replies in one. messageId is the message's id, its Slack ts, from messages_list or messages_search; refs_resolve turns a Slack permalink into both ids.",
    })
      .setPayload(MessageRef)
      .addSuccess(MessageContext)
      .addError(endpointOf(ChatReadApi, "replies").errorSchema)
  )
  .add(
    rpcList("messages", "replies", endpointOf(ChatReadApi, "replies"), {
      scope: "chat:read",
      risk: "read",
      summary: "Read a thread's replies",
      description:
        "A thread's root message, then its replies oldest first. conversationId comes from conversations_list and messageId is the root message's id from messages_list or messages_threads.",
      item: PublicMessage,
      filters: MessageRef.fields,
      extra: { root: PublicMessage, members: Schema.Array(Member) },
    })
  )
  .add(
    rpcList("messages", "search", endpointOf(ChatSearchApi, "search"), {
      scope: "chat:read",
      risk: "read",
      summary: "Search chat messages",
      description:
        "Searches a workspace's messages by text in q, best match first, or newest first when sort is newest. type dms searches only DMs; threads includes thread replies. in narrows to one conversationId from conversations_list, from to one Slack member id from people_list, after and before to a date range, and has to messages with a link, file, reaction or pin. workspaceId comes from workspaces_list.",
      item: Schema.Struct({ ...MessageHit.fields, message: PublicMessage }),
      filters: {
        ...SearchParams.omit("provider", "page").fields,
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
        "Posts a message as you in a channel or DM. Set threadRootId to the root message's id to reply in its thread, and broadcast to also show that reply in the channel. conversationId comes from conversations_list or conversations_open_dm.",
    }).setPayload(
      withBody(
        Schema.Struct({
          ...ConversationRef.fields,
          ...MessageBody.fields,
          threadRootId: Schema.optional(SlackThreadRootId),
          broadcast: Schema.optional(Schema.Boolean),
        })
      )
    )
  )
  .add(
    rpcFrom("messages", "draft", endpointOf(ChatSavedApi, "saveDraft"), {
      scope: "chat:write",
      risk: "inApp",
      summary: "Save a draft message",
      description:
        "Puts a draft in the composer of a channel, DM or thread for you to review and send. Nothing is posted. Set threadRootId to the root message's id to draft a thread reply. List drafts with messages_drafts. conversationId comes from conversations_list or conversations_open_dm.",
    }).setPayload(
      withBody(
        Schema.Struct({
          ...ConversationRef.fields,
          ...MessageBody.fields,
          threadRootId: Schema.optional(SlackThreadRootId),
        })
      )
    )
  )
  .add(
    rpcFrom("messages", "edit", endpointOf(ChatWriteApi, "edit"), {
      scope: "chat:write",
      risk: "outward",
      summary: "Edit a message you posted",
      description:
        "Replaces the text of a message you posted; everyone sees it marked edited. conversationId comes from conversations_list and messageId from messages_list or messages_sent.",
    }).setPayload(
      withBody(Schema.Struct({ ...MessageRef.fields, ...MessageBody.fields }))
    )
  )
  .add(
    rpcFrom("messages", "react", endpointOf(ChatWriteApi, "react"), {
      scope: "chat:write",
      risk: "outward",
      summary: "React to a message",
      description:
        "Adds your emoji reaction to a message. emoji is the Slack name without colons, such as eyes or white_check_mark; workspaces_emoji lists custom ones. Remove it with messages_unreact. conversationId comes from conversations_list and messageId from messages_list.",
    }).setPayload(Reaction)
  )
  .middleware(AgentAuthentication) {}
