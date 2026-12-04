import { defineConfig } from "drizzle-kit";
import { migrationsTable } from "./src/db/migrations";

const url = process.env.DATABASE_URL;

export default defineConfig({
  dialect: "postgresql",
  ...(url ? { dbCredentials: { url } } : {}),
  schema: ["./src/db/ledger-schema.ts", "./src/db/tables"],
  out: "./drizzle-ledger",
  schemaFilter: ["ledger"],
  migrations: {
    schema: migrationsTable.migrationsSchema,
    table: migrationsTable.migrationsTable,
  },
});
