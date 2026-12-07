import { Schema } from "effect";
import { ActorKey, SubjectKey } from "./envelope";
import { PersonId } from "./ids";
import { LedgerEvent } from "./ledger-event";
import { Cursor, Page, PageLimit } from "./page";
import { QueryTime } from "./query-time";
import { WorkItem } from "./work";

const window = {
  from: Schema.optional(QueryTime),
  to: Schema.optional(QueryTime),
  limit: PageLimit,
  cursor: Schema.optional(Cursor),
};

export const TimelineQuery = Schema.Union(
  Schema.Struct({ person: PersonId, ...window }),
  Schema.Struct({ actor: ActorKey, ...window })
);
export type TimelineQuery = typeof TimelineQuery.Type;

export const TimelineGroup = Schema.Union(
  Schema.TaggedStruct("work", { work: WorkItem, latest: LedgerEvent }),
  Schema.TaggedStruct("subject", { subject: SubjectKey, latest: LedgerEvent })
);
export type TimelineGroup = typeof TimelineGroup.Type;

export const TimelineResult = Page(TimelineGroup);
export type TimelineResult = typeof TimelineResult.Type;
