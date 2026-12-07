import { Schema } from "effect";
import { ActorKey } from "./envelope";
import { PersonId } from "./ids";
import { Cursor, Page, PageLimit } from "./page";
import { QueryTime } from "./query-time";
import { Text } from "./text";
import { BoardState, WorkHeadline, WorkItem } from "./work";

export const WorkListQuery = Schema.Struct({
  board: Schema.optional(BoardState),
  person: Schema.optional(PersonId),
  q: Schema.optional(Text(200)),
  from: Schema.optional(QueryTime),
  to: Schema.optional(QueryTime),
  limit: PageLimit,
  cursor: Schema.optional(Cursor),
});
export type WorkListQuery = typeof WorkListQuery.Type;

export const WorkStatus = Schema.Struct({
  type: Text(100),
  title: Text(300),
  at: Schema.DateTimeUtc,
  detail: Schema.optional(Text(200)),
});
export type WorkStatus = typeof WorkStatus;

export const MAX_SUMMARY = 8;

export const WorkPerson = Schema.Struct({
  actor: ActorKey,
  person: Schema.optional(PersonId),
});
export type WorkPerson = typeof WorkPerson.Type;

export const WorkSummary = Schema.Struct({
  item: WorkItem,
  ...WorkHeadline.fields,
  status: Schema.optional(WorkStatus),
  kinds: Schema.Array(Text(100)).pipe(Schema.maxItems(MAX_SUMMARY)),
  people: Schema.Array(WorkPerson).pipe(Schema.maxItems(MAX_SUMMARY)),
});
export type WorkSummary = typeof WorkSummary.Type;

export const WorkListResult = Page(WorkSummary);
export type WorkListResult = typeof WorkListResult.Type;
