import { instant, oneOf } from "@avazal/accounts/tables/columns";
import { integer, jsonb, primaryKey, text } from "drizzle-orm/pg-core";
import { orgId } from "../columns";
import { ledger } from "../ledger-schema";
import { ofSource } from "./sources";

export const batches = ledger.table(
  "batches",
  {
    orgId: orgId(),
    id: text("id").notNull(),
    sourceId: text("source_id").notNull(),
    kind: text("kind").notNull(),
    mappingVersion: text("mapping_version").notNull(),
    mapping: jsonb("mapping"),
    generation: integer("generation"),
    supersedes: text("supersedes"),
    createdAt: instant("created_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.orgId, table.id] }),
    ofSource("batches_source_fk", table.orgId, table.sourceId),
    oneOf("batches_kind_check", table.kind, ["backfill", "replay"]),
  ]
);
