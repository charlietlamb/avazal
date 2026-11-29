import { Schema } from "effect";
import {
  ArtifactId,
  ArtifactItem,
  ArtifactKind,
} from "../agents/runs/artifacts";
import { RunState } from "../agents/runs/events";
import { HarnessId } from "../agents/runs/harness";
import { AgentRunId } from "../agents/runs/ids";
import { RunSource } from "../agents/runs/run";
import { EventTime } from "../calendar/calendar";
import { ConversationKind } from "../chat/chat";
import { ChatWorkspaceId, ConversationId, ExternalId } from "../chat/ids";
import { DocumentId } from "../documents/documents";
import { LinearPriority, LinearState } from "../linear/linear";
import { FileProvider } from "./object-ref";

const Base = { url: Schema.String, title: Schema.String };

export const MailThreadId = Schema.TemplateLiteral("mthr_", Schema.String);
export const CalendarEventId = Schema.TemplateLiteral("cevt_", Schema.String);
export const LinearIssueId = Schema.TemplateLiteral("lin_", Schema.String);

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
  }),
  Schema.TaggedStruct("List", {
    ...Base,
    workspaceId: ChatWorkspaceId,
    conversationId: Schema.NullOr(ConversationId),
    fileId: ExternalId,
    item: Schema.NullOr(ExternalId),
    itemTitle: Schema.optional(Schema.String),
    itemDone: Schema.optional(Schema.Boolean),
    editedAt: Schema.optional(Schema.Date),
  }),
  Schema.TaggedStruct("File", {
    ...Base,
    workspaceId: ChatWorkspaceId,
    conversationId: Schema.NullOr(ConversationId),
    fileId: ExternalId,
    kind: Schema.Literal("canvas", "file"),
    messageId: Schema.NullOr(ExternalId),
    editedAt: Schema.optional(Schema.Date),
  }),
  Schema.TaggedStruct("Person", {
    ...Base,
    workspaceId: ChatWorkspaceId,
    memberId: ExternalId,
  }),
  Schema.TaggedStruct("Run", {
    ...Base,
    id: AgentRunId,
    harness: HarnessId,
    state: RunState,
    target: Schema.NullOr(Schema.String),
    requester: Schema.String,
    source: RunSource,
    step: Schema.NullOr(Schema.String),
    startedAt: Schema.Date,
    updatedAt: Schema.Date,
  }),
  Schema.TaggedStruct("Artifact", {
    ...Base,
    id: ArtifactId,
    kind: ArtifactKind,
    workspaceId: Schema.String,
    workspaceName: Schema.String,
    runId: AgentRunId,
    harness: HarnessId,
    source: Schema.NullOr(Schema.String),
    items: Schema.Array(ArtifactItem),
    createdAt: Schema.Date,
  }),
  Schema.TaggedStruct("LinearIssue", {
    ...Base,
    id: LinearIssueId,
    identifier: Schema.String,
    state: LinearState,
    priority: LinearPriority,
    assignee: Schema.NullOr(Schema.String),
  })
);
export type ObjectSummary = typeof ObjectSummary.Type;
export type SummaryOf<Tag extends ObjectSummary["_tag"]> = Extract<
  ObjectSummary,
  { _tag: Tag }
>;

const PANE_TAGS: ReadonlySet<ObjectSummary["_tag"]> = new Set([
  "MailThread",
  "CalendarEvent",
  "Document",
]);
export type PaneSummary = SummaryOf<
  "MailThread" | "CalendarEvent" | "Document"
>;
export const isPaneSummary = (summary: ObjectSummary): summary is PaneSummary =>
  PANE_TAGS.has(summary._tag);
export type SearchSummary = PaneSummary | SummaryOf<"Conversation">;
export const isSearchSummary = (
  summary: ObjectSummary
): summary is SearchSummary =>
  summary._tag === "Conversation" || isPaneSummary(summary);
