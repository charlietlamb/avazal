import { instant } from "@avazal/accounts/tables/columns";
import {
  boolean,
  foreignKey,
  integer,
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
    enabled: boolean("enabled").notNull().default(true),
    generation: integer("generation").notNull().default(1),
    grantedAt: instant("granted_at").notNull(),
    createdAt: instant("created_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.orgId, table.id] })]
);

export const ofSource = (name: string, org: PgColumn, source: PgColumn) =>
  foreignKey({
    name,
    columns: [org, source],
    foreignColumns: [sources.orgId, sources.id],
  });
