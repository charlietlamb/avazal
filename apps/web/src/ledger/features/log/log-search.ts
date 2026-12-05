import { Schema } from "effect";
import type { LogFilters } from "@/ledger/api/contract/log";
import { TIME_RANGES } from "@/ledger/api/contract/pending-operations";
import { SOURCE_KINDS } from "@/ledger/api/contract/source";
import { DEFAULT_RANGE, rangeStart } from "@/ledger/features/log/log-range";
import { type SearchOf, searchParams } from "@/ledger/lib/search-params";

const LOG_VIEWS = ["events", "chains"] as const;
export type LogView = (typeof LOG_VIEWS)[number];

const fields = {
  q: Schema.String,
  sources: Schema.Array(Schema.Literal(...SOURCE_KINDS)),
  people: Schema.Array(Schema.String),
  range: Schema.Literal(...TIME_RANGES),
  open: Schema.String,
  view: Schema.Literal(...LOG_VIEWS),
};

export const validateLogSearch = searchParams(fields);

export type LogSearch = SearchOf<typeof fields>;

export const toLogFilters = (search: LogSearch): LogFilters => ({
  query: search.q,
  from: rangeStart(search.range ?? DEFAULT_RANGE),
  person: search.people,
  sourceKind: search.sources as LogFilters["sourceKind"],
});
