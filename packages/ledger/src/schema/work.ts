import { Schema } from "effect";
import { SubjectKey } from "./envelope";
import { WorkId } from "./ids";
import { Confidence, LinkKey } from "./link";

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
