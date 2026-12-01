import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { ActivityKind, ActivityTab } from "../chat/api/read";
import { SearchHas, SearchSort } from "../chat/api/search";
import { ChatMessage } from "../chat/messages/message";
import { LaterState } from "../chat/messages/saved";
import { ThreadDraft } from "../mail/ai";
import {
  Attachment,
  AttachmentId,
  ReceivedAttachment,
} from "../mail/content/attachment";
import { AgentAuthentication } from "./agent-authentication";
import { Body } from "./body";
import { PublicId } from "./ids";
import { ItemFields } from "./item";
import { rpc, rpcList } from "./rpc";

export const AccountId = Schema.String.pipe(
  Schema.pattern(/^(chws|macc)_/)
).annotations({
  description:
    "A Slack workspace (chws_…) or a mailbox (macc_…), from accounts_list.",
});

export const MessageSource = Schema.Literal("slack", "gmail").annotations({
  description: "Slack chat or email.",
});

export const MessageState = Schema.Literal("sent", "draft", "scheduled");

const SlackProvider = Schema.Struct({
  source: Schema.Literal("slack"),
  message: ChatMessage,
});

const MailProvider = Schema.Struct({
  source: Schema.Literal("gmail"),
  subject: Schema.String,
  to: Schema.Array(Schema.String),
  cc: Schema.Array(Schema.String),
  bcc: Schema.Array(Schema.String),
  attachments: Schema.Array(Schema.Union(Attachment, ReceivedAttachment)),
  draft: Schema.optional(ThreadDraft),
});

export const PublicMessage = Schema.Struct({
  ...ItemFields,
  conversation: Schema.NullOr(Schema.String).annotations({
    description: "The conversation it belongs to, null for a new-email draft.",
  }),
  thread: Schema.NullOr(Schema.String).annotations({
    description: "The thread root's message id when it is a thread reply.",
  }),
  state: MessageState,
  from: Schema.NullOr(Schema.String),
  at: Schema.NullOr(Schema.Date).annotations({
    description:
      "When it was sent, will be sent (scheduled), or was last edited (draft).",
  }),
  markdown: Schema.String.annotations({
    description:
      "The content as markdown, with chat mentions as @name. Email text for email.",
  }),
  saved: Schema.optional(
    Schema.Struct({
      state: LaterState,
      remindAt: Schema.NullOr(Schema.Date),
    })
  ),
  activity: Schema.optional(
    Schema.Struct({ kind: ActivityKind, at: Schema.Date, done: Schema.Boolean })
  ),
  provider: Schema.optional(Schema.Union(SlackProvider, MailProvider)),
}).annotations({
  identifier: "PublicMessage",
  description:
    "A chat message or an email, sent, drafted or scheduled. Its id is the one every messages operation takes.",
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
});

export const Recipients = Schema.Struct({
  to: Schema.optional(Schema.Array(Schema.String)),
  cc: Schema.optional(Schema.Array(Schema.String)),
  bcc: Schema.optional(Schema.Array(Schema.String)),
}).annotations({
  description: "Email addresses, as `Name <a@b.com>` or `a@b.com`.",
});

export const AttachedFile = Schema.Struct({
  id: AttachmentId.annotations({
    description: "An upload, the att_ id files_create returns.",
  }),
  name: Schema.NonEmptyTrimmedString.annotations({
    description: "The file name the email shows.",
  }),
}).annotations({
  identifier: "AttachedFile",
  description: "A file uploaded with files_create, attached to an email.",
});
export type AttachedFile = typeof AttachedFile.Type;

const Saved = Schema.NullOr(
  Schema.Struct({
    state: Schema.optional(LaterState),
    remindAt: Schema.optional(Schema.NullOr(Schema.Date)),
  })
).annotations({
  description:
    "Save for later with an optional state and reminder; null removes it.",
});

const MessageId = PublicId.annotations({
  description:
    "A message id from messages_list, messages_get or conversations_get.",
});

const ConversationRef = PublicId.annotations({
  description: "A conversation id from conversations_list.",
});

export const CreateMessage = Schema.Struct({
  conversation: Schema.optional(ConversationRef),
  thread: Schema.optional(MessageId).annotations({
    description: "Reply in the thread of this root message.",
  }),
  account: Schema.optional(AccountId).annotations({
    description: "The mailbox to write a new email from.",
  }),
  ...Body.fields,
  ...Recipients.fields,
  subject: Schema.optional(Schema.String),
  from: Schema.optional(Schema.String).annotations({
    description: "A send-as address of the mailbox.",
  }),
  attachments: Schema.optional(Schema.Array(AttachedFile)),
  forward: Schema.optional(MessageId).annotations({
    description:
      "Forward this message to conversation (chat) or to `to` (email).",
  }),
  broadcast: Schema.optional(Schema.Boolean).annotations({
    description: "Also show a thread reply in the channel.",
  }),
  draft: Schema.optional(Schema.Boolean).annotations({
    description: "Save instead of sending.",
  }),
  sendAt: Schema.optional(Schema.Date).annotations({
    description: "Send at this time instead of now.",
  }),
  gapValues: Schema.optional(
    Schema.Record({ key: Schema.String, value: Schema.String })
  ).annotations({
    description: "Answers for the gaps in an email reply draft.",
  }),
});

export const UpdateMessage = Schema.Struct({
  id: MessageId,
  ...Body.fields,
  recipients: Schema.optional(Recipients),
  subject: Schema.optional(Schema.String),
  attachments: Schema.optional(Schema.Array(AttachedFile)),
  pinned: Schema.optional(Schema.Boolean),
  read: Schema.optional(Schema.Boolean).annotations({
    description: "true reads up to this message, false marks unread from it.",
  }),
  saved: Schema.optional(Saved),
  done: Schema.optional(Schema.Boolean).annotations({
    description: "Clear (true) or restore an activity item.",
  }),
  sendAt: Schema.optional(Schema.Date).annotations({
    description: "Reschedule a scheduled email.",
  }),
  stale: Schema.optional(Schema.Literal(false)).annotations({
    description: "false keeps a stale email reply draft as it is.",
  }),
});

export const MessageFilters = Schema.Struct({
  conversation: Schema.optional(ConversationRef),
  thread: Schema.optional(MessageId),
  account: Schema.optional(AccountId),
  source: Schema.optional(MessageSource),
  state: Schema.optional(MessageState),
  mine: Schema.optional(Schema.Boolean),
  pinned: Schema.optional(Schema.Boolean),
  saved: Schema.optional(LaterState),
  following: Schema.optional(Schema.Boolean),
  activity: Schema.optional(ActivityTab),
  query: Schema.optional(Schema.String),
  from: Schema.optional(PublicId).annotations({
    description: "Only messages from this person (people_list id).",
  }),
  after: Schema.optional(Schema.Date),
  before: Schema.optional(Schema.Date),
  has: Schema.optional(SearchHas),
  sort: Schema.optional(SearchSort),
});

export const SendMessage = Schema.Struct({
  id: MessageId,
  conversation: Schema.optional(ConversationRef),
  sendAt: Schema.optional(Schema.Date),
});

export class PublicMessagesApi extends HttpApiGroup.make("messages")
  .add(
    rpcList("messages", "list", {
      scope: "messages:read",
      risk: "read",
      summary: "List or search messages",
      description:
        "Pick what to list with one filter. conversation: its messages, newest first (an email thread's messages oldest first). thread: a chat thread's root then replies. state draft or scheduled: unsent messages. mine: messages you sent. pinned, saved, following and activity: those lists. query: search, with from, after, before, has and sort. Slack needs account (from accounts_list) unless conversation is given.",
      item: PublicMessage,
      filters: MessageFilters.fields,
    })
  )
  .add(
    rpc("messages", "get", {
      scope: "messages:read",
      risk: "read",
      summary: "Read a message",
      resource: "messages",
      description:
        "One chat message with its whole thread when it starts or replies in one, or a new-email draft or scheduled email. Reply drafts come with conversations_get.",
    })
      .setPayload(Schema.Struct({ id: MessageId }))
      .addSuccess(MessageContext)
  )
  .add(
    rpc("messages", "create", {
      scope: "messages:write",
      risk: "outward",
      inAppWhen: "draft",
      summary: "Post, reply, write or forward a message",
      description:
        "Posts to a conversation, replies in a thread, writes an email (to, cc, bcc, subject) or forwards (forward). draft saves instead of sending; sendAt schedules. On an email thread with no body Avazal writes the reply draft in the background; read it with conversations_get. Sending an email reply needs its reply draft. Needs the messages:send scope unless draft.",
    })
      .setPayload(CreateMessage)
      .addSuccess(
        Schema.NullOr(PublicMessage).annotations({
          description:
            "The message, or null when Avazal was asked to write an email reply draft in the background.",
        })
      )
  )
  .add(
    rpc("messages", "update", {
      scope: "messages:write",
      risk: "outward",
      summary: "Edit a message or change its state",
      description:
        "Edits a message or draft you wrote (body, recipients, subject, attachments) and changes its pinned, read, saved, done or sendAt state. Fields apply in that order.",
    })
      .setPayload(UpdateMessage)
      .addSuccess(PublicMessage)
  )
  .add(
    rpc("messages", "delete", {
      scope: "messages:write",
      risk: "outward",
      summary: "Delete a message, draft or scheduled send",
      description:
        "Deletes a message you posted for everyone, discards a draft, or cancels a scheduled send. Cancelling a scheduled email puts it back as a draft, returned as restored.",
    })
      .setPayload(Schema.Struct({ id: MessageId }))
      .addSuccess(
        Schema.Struct({
          id: Schema.String,
          restored: Schema.NullOr(PublicMessage),
        })
      )
  )
  .add(
    rpc("messages", "send", {
      scope: "messages:send",
      risk: "outward",
      summary: "Send a draft or scheduled message now",
      description:
        "Sends a draft or a scheduled message immediately, or at sendAt for an email draft. conversation is the thread, required for an email reply draft.",
    })
      .setPayload(SendMessage)
      .addSuccess(PublicMessage)
  )
  .middleware(AgentAuthentication) {}
