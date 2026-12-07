import { Schema } from "effect";
import { ActorKey, EventType, SubjectKey } from "./envelope";
import { Seq, SourceId } from "./ids";
import { LedgerEvent, ListFormat } from "./ledger-event";
import { LogFilters } from "./log-filters";
import { Cursor, Page, PageLimit } from "./page";
import { QueryTime } from "./query-time";
import { Text } from "./text";
import { EventWorks } from "./work";

export const SearchQuery = Schema.Struct({
  query: Schema.optional(Text(200)),
  limit: PageLimit,
  cursor: Schema.optional(Cursor),
  format: Schema.optionalWith(ListFormat, { default: () => "concise" }),
  type: Schema.optional(EventType),
  typePrefix: Schema.optional(Text(100).pipe(Schema.pattern(/^[a-z0-9._-]+$/))),
  subject: Schema.optional(SubjectKey),
  actor: Schema.optional(ActorKey),
  source: Schema.optional(SourceId),
  from: Schema.optional(QueryTime),
  to: Schema.optional(QueryTime),
  ...LogFilters,
});
export type SearchQuery = typeof SearchQuery.Type;

export const SearchResult = Schema.Struct({
  ...Page(LedgerEvent).fields,
  asOfSeq: Schema.optional(Seq),
  older: Schema.optional(Schema.Literal("truncated")),
  works: Schema.optional(EventWorks),
});
export type SearchResult = typeof SearchResult.Type;
