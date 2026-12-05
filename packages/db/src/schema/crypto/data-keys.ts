import { dataKeyTable } from "@avazal/crypto/keys/data-keys/data-key-table";
import { pgTable } from "drizzle-orm/pg-core";

export const dataKey = dataKeyTable(pgTable);
