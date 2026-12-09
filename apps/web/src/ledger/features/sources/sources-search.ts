import { Schema } from "effect";
import { type SearchOf, searchParams } from "@/ledger/lib/search-params";

const fields = {
  q: Schema.String,
  status: Schema.Literal("live", "disconnected", "waiting"),
  view: Schema.Literal("list", "grid"),
  github: Schema.Literal(
    "connected",
    "updated",
    "approval",
    "cancelled",
    "failed",
    "conflict",
    "owner"
  ),
  slack: Schema.Literal("connected", "cancelled", "failed", "conflict"),
  source: Schema.String,
  via: Schema.Literal("organization"),
  team: Schema.String,
  linear: Schema.Literal("connected", "cancelled", "failed", "conflict"),
  gmail: Schema.Literal("connected", "link", "linked", "failed"),
  installation: Schema.Int.pipe(Schema.positive()),
};

export const githubUpdateHref = (installation: number) =>
  `/api/ledger/github/setup?${new URLSearchParams({
    installation_id: String(installation),
    setup_action: "update",
  })}`;

export const validateSourcesSearch = searchParams(fields);

export type SourcesSearch = SearchOf<typeof fields>;
