import { Schema } from "effect";
import { type SearchOf, searchParams } from "@/ledger/lib/search-params";

const fields = {
  q: Schema.String,
  status: Schema.Literal("live", "disconnected", "waiting"),
  view: Schema.Literal("list", "grid"),
  add: Schema.Boolean,
  github: Schema.Literal(
    "connected",
    "approval",
    "cancelled",
    "failed",
    "conflict",
    "owner"
  ),
  slack: Schema.Literal("connected", "cancelled", "failed", "conflict"),
  source: Schema.String,
  installation: Schema.String,
  linear: Schema.Literal("connected", "cancelled", "failed", "conflict"),
};

export const validateSourcesSearch = searchParams(fields);

export type SourcesSearch = SearchOf<typeof fields>;
