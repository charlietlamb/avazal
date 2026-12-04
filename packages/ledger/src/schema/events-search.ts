import { Schema } from "effect";
import { ActorKey, EventType, SubjectKey } from "./envelope";
import { SourceId } from "./ids";
import { Format, LedgerEvent } from "./ledger-event";
import { Cursor, Page, PageLimit } from "./page";
import { Text } from "./text";

export const SearchQuery = Schema.Struct({
  query: Text(200),
  limit: PageLimit,
  cursor: Schema.optional(Cursor),
  format: Schema.optionalWith(Format, { default: () => "concise" }),
  type: Schema.optional(EventType),
  typePrefix: Schema.optional(Text(100).pipe(Schema.pattern(/^[a-z0-9._-]+$/))),
  subject: Schema.optional(SubjectKey),
  actor: Schema.optional(ActorKey),
  source: Schema.optional(SourceId),
});
export type SearchQuery = typeof SearchQuery.Type;

export const SearchResult = Schema.Struct({
  ...Page(LedgerEvent).fields,
  older: Schema.optional(Schema.Literal("truncated")),
});
export type SearchResult = typeof SearchResult.Type;
