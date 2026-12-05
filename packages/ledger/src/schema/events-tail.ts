import { Schema } from "effect";
import { Seq } from "./ids";
import { Format, LedgerEvent } from "./ledger-event";
import { LogFilters } from "./log-filters";
import { PageLimit } from "./page";
import { EventWorks } from "./work";

export const TailQuery = Schema.Struct({
  afterSeq: Seq,
  limit: PageLimit,
  format: Schema.optionalWith(Format, { default: () => "concise" }),
  ...LogFilters,
});
export type TailQuery = typeof TailQuery.Type;

export const TailResult = Schema.Struct({
  items: Schema.Array(LedgerEvent).pipe(Schema.maxItems(100)),
  nextSeq: Seq,
  works: Schema.optional(EventWorks),
});
export type TailResult = typeof TailResult.Type;
