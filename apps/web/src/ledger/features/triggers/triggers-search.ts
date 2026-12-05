import { Schema } from "effect";
import { type SearchOf, searchParams } from "@/ledger/lib/search-params";

const fields = {
  q: Schema.String,
  status: Schema.Literal("on", "failing", "paused"),
  source: Schema.String,
};

export const validateTriggersSearch = searchParams(fields);

export type TriggersSearch = SearchOf<typeof fields>;
