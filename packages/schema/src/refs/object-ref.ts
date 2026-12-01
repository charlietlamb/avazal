import { Schema } from "effect";
import { ObjectId } from "./object-id";

const ChatFocus = {
  message: Schema.NullOr(Schema.String),
  thread: Schema.NullOr(Schema.String),
};

export const FileProvider = Schema.Literal("slack", "google-drive");
export type FileProvider = typeof FileProvider.Type;

export const ObjectRef = Schema.Union(
  Schema.TaggedStruct("MailMessage", {
    rfc822Id: Schema.String.annotations({
      description: "The email's Message-ID header.",
    }),
  }),
  Schema.TaggedStruct("MailThread", {
    threadId: Schema.String.annotations({
      description: "An email thread. From threads_list or inbox_next.",
    }),
  }),
  Schema.TaggedStruct("CalendarEvent", {
    eventId: Schema.String.annotations({
      description:
        "A calendar event, the eventId events_get and events_respond take. From events_list.",
    }),
    calendarId: Schema.NullOr(Schema.String).annotations({
      description: "A calendar, the id from calendars_list.",
    }),
  }),
  Schema.TaggedStruct("ChatRef", { conversation: Schema.String, ...ChatFocus }),
  Schema.TaggedStruct("ChatList", {
    fileId: Schema.String.annotations({
      description: "The Slack List's file id.",
    }),
    item: Schema.NullOr(Schema.String),
  }),
  Schema.TaggedStruct("ChatMember", { member: Schema.String }),
  Schema.TaggedStruct("RemoteFile", {
    provider: FileProvider,
    fileId: Schema.String.annotations({
      description: "The file's id at its provider.",
    }),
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
