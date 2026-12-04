import { fileURLToPath } from "node:url";

export const migrationsFolder = fileURLToPath(
  new URL("../../drizzle-ledger", import.meta.url)
);

export const migrationsTable = {
  migrationsSchema: "drizzle",
  migrationsTable: "__ledger_migrations",
} as const;
