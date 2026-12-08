import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { ChannelName } from "../chat/api/channels";
import { Conversation, ConversationKind } from "../chat/chat";
import { Folder, InboxTab, Tab, ThreadDraftSummary } from "../mail/ai";
import { MailAccountWireId } from "../mail/wire-ids";
import { AgentAuthentication } from "./agent-authentication";
import { PublicId, publicId } from "./ids";
import { ItemFields } from "./item";
import { AccountId, MessageSource, PublicMessage } from "./messages";
import { rpc, rpcList } from "./rpc";

const SlackProvider = Schema.Struct({
  source: Schema.Literal("slack"),
  conversation: Conversation,
  memberCount: Schema.optional(Schema.NonNegativeInt),
  joined: Schema.optional(Schema.Boolean),
});

export const MailProvider = Schema.Struct({
  source: Schema.Literal("gmail"),
  accountId: MailAccountWireId.annotations({
    description: "The mailbox the thread is in, a macc_ id from accounts_list.",
  }),
  tab: Tab,
  from: Schema.String,
  fromEmail: Schema.String,
  snippet: Schema.String,
  messageCount: Schema.Number,
  draft: Schema.optional(ThreadDraftSummary),
});

export const PublicConversation = Schema.Struct({
  ...ItemFields,
  title: Schema.String,
  kind: Schema.Union(ConversationKind, Schema.Literal("email")),
  unread: Schema.optional(Schema.NonNegativeInt).annotations({
    description:
      "Unread messages; for an email thread 1 when unread. Left out when unknown.",
  }),
  mentions: Schema.optional(Schema.NonNegativeInt),
  archived: Schema.Boolean,
  lastMessageAt: Schema.NullOr(Schema.Date),
  provider: Schema.optional(Schema.Union(SlackProvider, MailProvider)),
}).annotations({
  identifier: "PublicConversation",
  description: "A Slack channel or DM, or an email thread.",
});
export type PublicConversation = typeof PublicConversation.Type;

const ConversationId = publicId({
  description: "A conversation id from conversations_list.",
});

const MemberIds = Schema.Array(PublicId).pipe(Schema.minItems(1)).annotations({
  description: "Slack member ids (chws_…@U…) from people_list.",
});

export const ConversationFilters = Schema.Struct({
  account: Schema.optional(AccountId),
  source: Schema.optional(MessageSource),
  membership: Schema.optional(Schema.Literal("joined", "all")),
  query: Schema.optional(Schema.String),
  tab: Schema.optional(InboxTab),
  folder: Schema.optional(Folder),
});

export const CreateConversation = Schema.Struct({
  account: AccountId,
  name: Schema.optional(ChannelName),
  private: Schema.optional(Schema.Boolean),
  purpose: Schema.optional(Schema.String),
  members: Schema.optional(MemberIds),
});

export const UpdateConversation = Schema.Struct({
  name: Schema.optional(ChannelName),
  topic: Schema.optional(Schema.String),
  purpose: Schema.optional(Schema.String),
  archived: Schema.optional(Schema.Boolean),
  joined: Schema.optional(Schema.Boolean),
  open: Schema.optional(Schema.Literal(false)),
  read: Schema.optional(Schema.Boolean),
  addMembers: Schema.optional(MemberIds),
  removeMembers: Schema.optional(MemberIds),
  id: ConversationId,
});

export class PublicConversationsApi extends HttpApiGroup.make("conversations")
  .add(
    rpcList("conversations", "list", {
      scope: "messages:read",
      risk: "read",
      summary: "List channels, DMs and email threads",
      description:
        "Slack: your channels and DMs with unread counts, most recently active first; membership all browses public channels you have not joined, and query filters by name. Email: threads, newest first, narrowed by tab or folder. Give account or source; each item's id is the conversation id other operations take.",
      item: PublicConversation,
      filters: ConversationFilters.fields,
    })
  )
  .add(
    rpc("conversations", "get", {
      scope: "messages:read",
      risk: "read",
      summary: "Read a conversation",
      resource: "conversations",
      description:
        "A conversation with its newest messages; older ones come from messages_list. An email thread also returns the reply draft Avazal prepared, if any.",
    })
      .setPayload(Schema.Struct({ id: ConversationId }))
      .addSuccess(
        Schema.Struct({
          conversation: PublicConversation,
          messages: Schema.Array(PublicMessage),
          hasOlder: Schema.Boolean,
          draft: Schema.NullOr(PublicMessage),
        })
      )
  )
  .add(
    rpc("conversations", "create", {
      scope: "messages:write",
      risk: "outward",
      summary: "Create a channel or open a DM",
      description:
        "Slack only. Pass name for a channel (lowercase letters, digits, - and _; private for a private one), or members for the DM or group DM with those people. account is a Slack workspace from accounts_list.",
    })
      .setPayload(CreateConversation)
      .addSuccess(PublicConversation)
  )
  .add(
    rpc("conversations", "update", {
      scope: "messages:write",
      risk: "outward",
      summary: "Change a conversation",
      description:
        "Applies the fields you pass in this order: name, topic, purpose, joined, open, addMembers, removeMembers, read, archived. Slack: all fields. Email: archived and read. read true marks everything read, false marks the newest message unread; open false hides a DM until someone writes in it.",
    })
      .setPayload(UpdateConversation)
      .addSuccess(PublicConversation)
  )
  .middleware(AgentAuthentication) {}
