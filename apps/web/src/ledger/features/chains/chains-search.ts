import { Schema } from "effect";
import { TIME_RANGES } from "@/ledger/api/contract/pending-operations";
import { type SearchOf, searchParams } from "@/ledger/lib/search-params";

export const CHAIN_STATES = [
  "todo",
  "in_progress",
  "in_review",
  "deploy_failed",
  "shipped",
  "closed",
  "canceled",
] as const;

const fields = {
  q: Schema.String,
  state: Schema.Literal(...CHAIN_STATES),
  person: Schema.String,
  range: Schema.Literal(...TIME_RANGES),
};

export const validateChainsSearch = searchParams(fields);

export type ChainsSearch = SearchOf<typeof fields>;
