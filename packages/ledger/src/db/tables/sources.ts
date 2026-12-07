import { instant } from "@avazal/accounts/tables/columns";
import { bytea } from "@avazal/db-client/columns";
import {
  bigint,
  boolean,
  foreignKey,
  index,
  integer,
  jsonb,
  type PgColumn,
  primaryKey,
  text,
} from "drizzle-orm/pg-core";
import { orgId } from "../columns";
import { ledger } from "../ledger-schema";

export const sources = ledger.table(
  "sources",
  {
    orgId: orgId(),
    id: text("id").notNull(),
    kind: text("kind").notNull(),
    name: text("name").notNull(),
    secrets: bytea("secrets"),
    mapping: jsonb("mapping"),
    createdBy: text("created_by").notNull(),
    enabled: boolean("enabled").notNull().default(true),
    generation: integer("generation").notNull().default(1),
    visibilitySeq: bigint("visibility_seq", { mode: "number" }),
    privateTo: text("private_to"),
    senderDomain: text("sender_domain"),
    senderName: text("sender_name"),
    senderLogo: text("sender_logo"),
    grantedAt: instant("granted_at").notNull(),
    createdAt: instant("created_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.orgId, table.id] }),
    index("sources_id_idx").on(table.id),
    index("sources_creator_idx").on(
      table.orgId,
      table.createdBy,
      table.createdAt
    ),
  ]
);

export const ofSource = (name: string, org: PgColumn, source: PgColumn) =>
  foreignKey({
    name,
    columns: [org, source],
    foreignColumns: [sources.orgId, sources.id],
  });
