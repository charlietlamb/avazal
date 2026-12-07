import { sql } from "drizzle-orm";
import { primaryKey, text } from "drizzle-orm/pg-core";
import { orgId } from "../columns";
import { ledger } from "../ledger-schema";

export const restrictedScopes = ledger.table(
  "restricted_scopes",
  {
    orgId: orgId(),
    keyScope: text("key_scope").notNull(),
    viewers: text("viewers").array().notNull().default(sql`'{}'::text[]`),
  },
  (table) => [primaryKey({ columns: [table.orgId, table.keyScope] })]
);
