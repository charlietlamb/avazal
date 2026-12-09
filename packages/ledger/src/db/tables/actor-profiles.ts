import { instant } from "@avazal/accounts/tables/columns";
import { bytea } from "@avazal/db-client/columns";
import { boolean, primaryKey, text } from "drizzle-orm/pg-core";
import { orgId } from "../columns";
import { ledger } from "../ledger-schema";

export const actorProfiles = ledger.table(
  "actor_profiles",
  {
    orgId: orgId(),
    actor: text("actor").notNull(),
    image: text("image"),
    photo: text("photo"),
    contact: bytea("contact").notNull(),
    listed: boolean("listed").notNull().default(false),
    team: boolean("team").notNull().default(false),
    checkedAt: instant("checked_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.orgId, table.actor] })]
);
