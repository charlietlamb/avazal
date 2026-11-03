import { Schema } from "effect";

export const Profile = Schema.Struct({
  emailAddress: Schema.String,
  historyId: Schema.String,
});

const Header = Schema.Struct({ name: Schema.String, value: Schema.String });

interface Part {
  readonly body?:
    | {
        readonly attachmentId?: string | undefined;
        readonly data?: string | undefined;
        readonly size?: number | undefined;
      }
    | undefined;
  readonly filename?: string | undefined;
  readonly headers?: readonly (typeof Header.Type)[] | undefined;
  readonly mimeType: string;
  readonly parts?: readonly Part[] | undefined;
}

export const MessagePart: Schema.Schema<Part> = Schema.Struct({
  mimeType: Schema.String,
  filename: Schema.optional(Schema.String),
  headers: Schema.optional(Schema.Array(Header)),
  body: Schema.optional(
    Schema.Struct({
      data: Schema.optional(Schema.String),
      attachmentId: Schema.optional(Schema.String),
      size: Schema.optional(Schema.Number),
    })
  ),
  parts: Schema.optional(
    Schema.Array(Schema.suspend((): Schema.Schema<Part> => MessagePart))
  ),
});

export const Message = Schema.Struct({
  id: Schema.String,
  threadId: Schema.String,
  labelIds: Schema.optionalWith(Schema.Array(Schema.String), {
    default: () => [],
  }),
  snippet: Schema.optionalWith(Schema.String, { default: () => "" }),
  internalDate: Schema.NumberFromString,
  payload: MessagePart,
});
export type Message = typeof Message.Type;
export type MessagePart = typeof MessagePart.Type;

export const headerOf = (part: MessagePart, name: string) =>
  part.headers?.find((header) => header.name.toLowerCase() === name)?.value;

export const AttachmentBody = Schema.Struct({ data: Schema.String });

const MessageRef = Schema.Struct({ id: Schema.String });

export const MessageList = Schema.Struct({
  messages: Schema.optionalWith(Schema.Array(MessageRef), {
    default: () => [],
  }),
  nextPageToken: Schema.optional(Schema.String),
});

const Changed = Schema.Struct({ message: MessageRef });

export const HistoryList = Schema.Struct({
  history: Schema.optionalWith(
    Schema.Array(
      Schema.Struct({
        messagesAdded: Schema.optional(Schema.Array(Changed)),
        messagesDeleted: Schema.optional(Schema.Array(Changed)),
        labelsAdded: Schema.optional(Schema.Array(Changed)),
        labelsRemoved: Schema.optional(Schema.Array(Changed)),
      })
    ),
    { default: () => [] }
  ),
  historyId: Schema.String,
  nextPageToken: Schema.optional(Schema.String),
});

export const WatchResponse = Schema.Struct({
  historyId: Schema.String,
  expiration: Schema.NumberFromString,
});

export const Sent = Schema.Struct({
  id: Schema.String,
  threadId: Schema.String,
});

export const SendAsList = Schema.Struct({
  sendAs: Schema.optionalWith(
    Schema.Array(
      Schema.Struct({
        sendAsEmail: Schema.String,
        displayName: Schema.optionalWith(Schema.String, {
          default: () => "",
        }),
        signature: Schema.optional(Schema.String),
        verificationStatus: Schema.optional(Schema.String),
        isDefault: Schema.optionalWith(Schema.Boolean, {
          default: () => false,
        }),
        isPrimary: Schema.optionalWith(Schema.Boolean, {
          default: () => false,
        }),
      })
    ),
    { default: () => [] }
  ),
});

export type SendAsEntry = (typeof SendAsList.Type)["sendAs"][number];

export const SentList = Schema.Struct({
  messages: Schema.optionalWith(Schema.Array(Sent), { default: () => [] }),
});

export const ErrorBody = Schema.Struct({
  error: Schema.Struct({
    code: Schema.Number,
    message: Schema.String,
    errors: Schema.optionalWith(
      Schema.Array(Schema.Struct({ reason: Schema.optional(Schema.String) })),
      { default: () => [] }
    ),
  }),
});
export type ErrorBody = typeof ErrorBody.Type;
