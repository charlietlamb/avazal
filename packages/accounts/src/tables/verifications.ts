import { type PgTableFn, pgTable, text } from "drizzle-orm/pg-core";
import { instant } from "./columns";

export const verificationTable = <Schema extends string | undefined>(
  table: PgTableFn<Schema>,
  name: string
) =>
  table(name, {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: instant("expires_at").notNull(),
    createdAt: instant("created_at"),
    updatedAt: instant("updated_at"),
  });

export const verification = verificationTable(pgTable, "verification");
