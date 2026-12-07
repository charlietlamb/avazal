import { Schema } from "effect";
import { SubjectKey } from "./envelope";
import { EventId, Seq, WorkId } from "./ids";
import { WaitingRow } from "./inbox";
import { Format, LedgerEvent } from "./ledger-event";
import { Link } from "./link";
import { WorkHeadline, WorkItem, WorkMember } from "./work";

export const MAX_WORK_EVENTS = 500;

export const MAX_WAITING_ROWS = 100;

export const WorkQuery = Schema.Struct({
  ref: Schema.Union(EventId, WorkId, SubjectKey),
  format: Schema.optionalWith(Format, { default: () => "concise" }),
  skip: Schema.optional(Schema.NonNegativeInt),
});
export type WorkQuery = typeof WorkQuery.Type;

export const WorkView = Schema.Struct({
  asOfSeq: Seq,
  item: WorkItem,
  ...WorkHeadline.fields,
  members: Schema.Array(WorkMember),
  events: Schema.Array(LedgerEvent).pipe(Schema.maxItems(MAX_WORK_EVENTS)),
  eventCount: Schema.NonNegativeInt,
  leading: Schema.optional(Schema.NonNegativeInt),
  links: Schema.Array(Link),
  suggestions: Schema.Array(Link),
  pendingJudgements: Schema.NonNegativeInt,
  waiting: Schema.Array(WaitingRow).pipe(Schema.maxItems(MAX_WAITING_ROWS)),
});
export type WorkView = typeof WorkView.Type;
