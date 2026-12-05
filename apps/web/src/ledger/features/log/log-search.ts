import { Schema } from "effect";
import {
  type EventsSearchInput,
  TIME_RANGES,
} from "@/ledger/api/contract/pending-operations";
import { SOURCE_KINDS } from "@/ledger/api/contract/source";
import { type SearchOf, searchParams } from "@/ledger/lib/search-params";

const fields = {
  q: Schema.String,
  sources: Schema.Array(Schema.Literal(...SOURCE_KINDS)),
  people: Schema.Array(Schema.String),
  range: Schema.Literal(...TIME_RANGES),
  open: Schema.String,
};

export const validateLogSearch = searchParams(fields);

export type LogSearch = SearchOf<typeof fields>;

export const DEFAULT_RANGE = "week";

export const toEventsInput = (search: LogSearch): EventsSearchInput => ({
  q: search.q,
  sources: search.sources,
  people: search.people,
  range: search.range ?? DEFAULT_RANGE,
});
