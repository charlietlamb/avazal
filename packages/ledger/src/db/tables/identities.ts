import { oneOf } from "@avazal/accounts/tables/columns";
import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  primaryKey,
  real,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { IdentityTier } from "../../schema/tier";
import { forwardRange, isNull, orgId, seq, untilSeq } from "../columns";
import { ledger } from "../ledger-schema";

export const identities = ledger.table(
  "identities",
  {
    orgId: orgId(),
    actor: text("actor").notNull(),
    personId: text("person_id").notNull(),
    tier: text("tier").notNull(),
    confidence: real("confidence").notNull(),
    applied: boolean("applied").notNull(),
    seq: seq(),
    untilSeq: untilSeq(),
  },
  (table) => [
    forwardRange("identities_range_check", table.seq, table.untilSeq),
    primaryKey({
      columns: [table.orgId, table.actor, table.personId, table.seq],
    }),
    oneOf("identities_tier_check", table.tier, IdentityTier.literals),
    uniqueIndex("identities_current_idx")
      .on(table.orgId, table.actor, table.personId)
      .where(isNull(table.untilSeq)),
    uniqueIndex("identities_applied_idx")
      .on(table.orgId, table.actor)
      .where(sql`${table.applied} and ${isNull(table.untilSeq)}`),
    index("identities_person_idx")
      .on(table.orgId, table.personId, table.actor)
      .where(isNull(table.untilSeq)),
  ]
);
