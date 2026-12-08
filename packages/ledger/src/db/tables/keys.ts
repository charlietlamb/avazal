import { instant, oneOf } from "@avazal/accounts/tables/columns";
import { bytea } from "@avazal/db-client/columns";
import { index, primaryKey, text, unique } from "drizzle-orm/pg-core";
import { KeyKind } from "../../schema/keys";
import { orgId } from "../columns";
import { ledger } from "../ledger-schema";

export const keys = ledger.table(
  "keys",
  {
    orgId: orgId(),
    id: text("id").notNull(),
    kind: text("kind").notNull(),
    name: text("name").notNull(),
    prefix: text("prefix").notNull(),
    hash: bytea("hash").notNull(),
    scopes: text("scopes").array().notNull(),
    createdBy: text("created_by").notNull(),
    createdAt: instant("created_at").notNull(),
    expiresAt: instant("expires_at"),
    lastUsedAt: instant("last_used_at"),
    revokedAt: instant("revoked_at"),
  },
  (table) => [
    primaryKey({ columns: [table.orgId, table.id] }),
    unique("keys_hash_key").on(table.hash),
    oneOf("keys_kind_check", table.kind, KeyKind.literals),
    index("keys_creator_idx").on(table.orgId, table.createdBy),
  ]
);
