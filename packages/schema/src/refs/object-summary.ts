import { HarnessId } from "@avazal/harnesses/schema/harness";
import { RunState } from "@avazal/harnesses/schema/run-state";
import { Schema } from "effect";
import {
  ArtifactId,
  ArtifactItem,
  ArtifactKind,
} from "../agents/runs/artifacts";
import { AgentRunId } from "../agents/runs/ids";
import { RunSource } from "../agents/runs/run";
import { EventTime } from "../calendar/calendar";
import { ConversationKind } from "../chat/chat";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
  SlackFileId,
  SlackMemberId,
  SlackMessageId,
} from "../chat/ids";
import { DocumentId } from "../documents/documents";
import { NamedId } from "../ids/prefixed-id";
import { LinearPriority, LinearState } from "../linear/linear";
import { FileProvider } from "./object-ref";

const Base = { url: Schema.String, title: Schema.String };

export const MailThreadId = NamedId("mthr_", "MailThreadId", "Mail thread");
export const CalendarEventId = NamedId(
  "cevt_",
  "CalendarEventId",
  "Calendar event"
);
export const LinearIssueId = NamedId("lin_", "LinearIssueId", "Linear issue");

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
    fileId: SlackFileId,
    item: Schema.NullOr(ExternalId),
    itemTitle: Schema.optional(Schema.String),
    itemDone: Schema.optional(Schema.Boolean),
    editedAt: Schema.optional(Schema.Date),
  }),
  Schema.TaggedStruct("File", {
    ...Base,
    workspaceId: ChatWorkspaceId,
    conversationId: Schema.NullOr(ConversationId),
    fileId: SlackFileId,
    kind: Schema.Literal("canvas", "file"),
    messageId: Schema.NullOr(SlackMessageId),
    editedAt: Schema.optional(Schema.Date),
  }),
  Schema.TaggedStruct("Person", {
    ...Base,
    workspaceId: ChatWorkspaceId,
    memberId: SlackMemberId,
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
    workspaceId: Schema.String.pipe(Schema.brand("OrganizationId")).annotations(
      {
        description: "The workspace the run posted in.",
      }
    ),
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
).annotations({
  identifier: "ObjectSummary",
  description:
    "A short summary of a referenced message, thread, document, run or issue.",
});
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
