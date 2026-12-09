import { Schema } from "effect";
import { SubjectKey } from "./envelope";
import { WorkId } from "./ids";
import { Confidence, LinkKey } from "./link";
import { MAX_PAGE } from "./page";
import { Text } from "./text";
import { WebUrl } from "./web-url";

export const BoardState = Schema.Literal(
  "todo",
  "in_progress",
  "in_review",
  "deploy_failed",
  "shipped",
  "closed",
  "canceled"
);
export type BoardState = typeof BoardState.Type;

const LinearState = Schema.Struct({
  name: Text(200),
  type: Schema.optional(Text(100)),
});
export type LinearState = typeof LinearState.Type;

export const WorkHeadline = Schema.Struct({
  key: Text(300),
  title: Text(300),
  board: BoardState,
  linearState: Schema.optional(LinearState),
  url: Schema.optional(WebUrl),
});
export type WorkHeadline = typeof WorkHeadline.Type;

export const EventWork = Schema.Struct({
  subject: SubjectKey,
  id: WorkId,
  ...WorkHeadline.omit("linearState").fields,
});
export type EventWork = typeof EventWork.Type;

export const EventWorks = Schema.Array(EventWork).pipe(
  Schema.maxItems(MAX_PAGE)
);

export const WorkState = Schema.Literal("open", "closed", "merged");
export type WorkState = typeof WorkState.Type;

export const MemberKind = Schema.Literal("part_of", "touches", "auto");
export type MemberKind = typeof MemberKind.Type;

export const WorkItem = Schema.Struct({
  id: WorkId,
  state: WorkState,
  anchor: Schema.optional(SubjectKey),
  mergedInto: Schema.optional(WorkId),
  openedAt: Schema.DateTimeUtc,
  lastAt: Schema.DateTimeUtc,
});
export type WorkItem = typeof WorkItem.Type;

export const WorkMember = Schema.Struct({
  subject: SubjectKey,
  kind: MemberKind,
  via: Schema.optional(LinkKey),
  confidence: Schema.optional(Confidence),
});
export type WorkMember = typeof WorkMember.Type;
