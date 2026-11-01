import { Schema } from "effect";
import { EventTime } from "../calendar";
import { ConversationKind } from "../chat";
import { ChatWorkspaceId, ConversationId } from "../chat-ids";
import { DocumentId } from "../documents";
import { FileProvider } from "./object-ref";

const Base = { url: Schema.String, title: Schema.String };

export const MailThreadId = Schema.TemplateLiteral("mthr_", Schema.String);
export const CalendarEventId = Schema.TemplateLiteral("cevt_", Schema.String);

export const DocumentSource = Schema.Literal(
  "avazal",
  ...FileProvider.literals
);
export type DocumentSource = typeof DocumentSource.Type;

export const ObjectSummary = Schema.Union(
  Schema.TaggedStruct("MailThread", {
    ...Base,
    id: MailThreadId,
    lastAt: Schema.Date,
  }),
  Schema.TaggedStruct("CalendarEvent", {
    ...Base,
    id: CalendarEventId,
    time: EventTime,
    meetingLink: Schema.NullOr(Schema.String),
  }),
  Schema.TaggedStruct("Document", {
    ...Base,
    id: DocumentId,
    source: DocumentSource,
  }),
  Schema.TaggedStruct("Conversation", {
    ...Base,
    id: ConversationId,
    kind: ConversationKind,
    workspaceId: ChatWorkspaceId,
    message: Schema.NullOr(Schema.String),
    thread: Schema.NullOr(Schema.String),
  })
);
export type ObjectSummary = typeof ObjectSummary.Type;
export type SummaryOf<Tag extends ObjectSummary["_tag"]> = Extract<
  ObjectSummary,
  { _tag: Tag }
>;
