import { Schema } from "effect";
import { ObjectId } from "./object-id";

const ChatFocus = {
  message: Schema.NullOr(Schema.String),
  thread: Schema.NullOr(Schema.String),
};

export const FileProvider = Schema.Literal("slack", "google-drive");
export type FileProvider = typeof FileProvider.Type;

export const ObjectRef = Schema.Union(
  Schema.TaggedStruct("MailMessage", { rfc822Id: Schema.String }),
  Schema.TaggedStruct("MailThread", { threadId: Schema.String }),
  Schema.TaggedStruct("CalendarEvent", {
    eventId: Schema.String,
    calendarId: Schema.NullOr(Schema.String),
  }),
  Schema.TaggedStruct("ChatRef", { conversation: Schema.String, ...ChatFocus }),
  Schema.TaggedStruct("ChatList", {
    fileId: Schema.String,
    item: Schema.NullOr(Schema.String),
  }),
  Schema.TaggedStruct("ChatMember", { member: Schema.String }),
  Schema.TaggedStruct("RemoteFile", {
    provider: FileProvider,
    fileId: Schema.String,
  }),
  Schema.TaggedStruct("LinearIssue", {
    workspace: Schema.String,
    identifier: Schema.String,
  }),
  Schema.TaggedStruct("Avazal", { id: ObjectId, ...ChatFocus })
).annotations({
  identifier: "ObjectRef",
  description: "A reference to a message, mail, file, issue or Avazal object.",
});
export type ObjectRef = typeof ObjectRef.Type;
export type RefTag = ObjectRef["_tag"];
export type RefOf<Tag extends RefTag> = Extract<ObjectRef, { _tag: Tag }>;

export const RefKey = Schema.String.pipe(Schema.brand("RefKey"));
export type RefKey = typeof RefKey.Type;

const focusKey = (message: string | null) =>
  message === null ? "" : `@${message}`;

const keyBody = (ref: ObjectRef): string => {
  switch (ref._tag) {
    case "MailMessage":
      return ref.rfc822Id;
    case "MailThread":
      return ref.threadId;
    case "CalendarEvent":
      return ref.eventId;
    case "ChatRef":
      return `${ref.conversation}${focusKey(ref.message)}`;
    case "ChatList":
      return `${ref.fileId}${focusKey(ref.item)}`;
    case "ChatMember":
      return ref.member;
    case "RemoteFile":
      return `${ref.provider}:${ref.fileId}`;
    case "LinearIssue":
      return `${ref.workspace}:${ref.identifier}`;
    case "Avazal":
      return `${ref.id}${focusKey(ref.message)}`;
    default:
      return ref satisfies never;
  }
};

export const refKey = (ref: ObjectRef): RefKey =>
  `${ref._tag}:${keyBody(ref)}` as RefKey;
