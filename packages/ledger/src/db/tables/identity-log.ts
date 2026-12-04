import { oneOf } from "@avazal/accounts/tables/columns";
import { check, index, primaryKey, real, text } from "drizzle-orm/pg-core";
import { LinkOp } from "../../schema/link";
import { IdentityTier } from "../../schema/tier";
import { decidedByHumans, nextSeq, orgId, unitInterval } from "../columns";
import { ledger } from "../ledger-schema";

export const identityLog = ledger.table(
  "identity_log",
  {
    orgId: orgId(),
    seq: nextSeq(),
    actor: text("actor").notNull(),
    personId: text("person_id").notNull(),
    op: text("op").notNull(),
    tier: text("tier").notNull(),
    confidence: real("confidence").notNull(),
    method: text("method").notNull(),
    decidedBy: text("decided_by"),
  },
  (table) => [
    primaryKey({ columns: [table.orgId, table.seq] }),
    oneOf("identity_log_op_check", table.op, LinkOp.literals),
    oneOf("identity_log_tier_check", table.tier, IdentityTier.literals),
    check("identity_log_confidence_check", unitInterval(table.confidence)),
    check(
      "identity_log_decided_by_check",
      decidedByHumans(table.tier, table.decidedBy)
    ),
    index("identity_log_actor_idx").on(table.orgId, table.actor, table.seq),
  ]
);
