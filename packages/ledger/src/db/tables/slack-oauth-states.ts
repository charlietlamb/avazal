import { instant } from "@avazal/accounts/tables/columns";
import { boolean, index, primaryKey, text } from "drizzle-orm/pg-core";
import { orgId } from "../columns";
import { ledger } from "../ledger-schema";

export const slackOauthStates = ledger.table(
  "slack_oauth_states",
  {
    orgId: orgId(),
    stateHash: text("state_hash").notNull(),
    adminId: text("admin_id").notNull(),
    bot: boolean("bot").notNull().default(false),
    createdAt: instant("created_at").notNull(),
    expiresAt: instant("expires_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.orgId, table.stateHash] }),
    index("slack_oauth_states_hash_idx").on(table.stateHash),
    index("slack_oauth_states_expiry_idx").on(table.expiresAt),
  ]
);
