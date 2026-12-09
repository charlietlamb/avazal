import { oneOf } from "@avazal/accounts/tables/columns";
import { bytea } from "@avazal/db-client/columns";
import { sql } from "drizzle-orm";
import {
  check,
  index,
  primaryKey,
  real,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { RelationClass } from "../../schema/relation";
import { LinkTier } from "../../schema/tier";
import {
  isNull,
  orgId,
  seq,
  supersedableRange,
  unitInterval,
  untilSeq,
} from "../columns";
import { ledger } from "../ledger-schema";

export const edges = ledger.table(
  "edges",
  {
    orgId: orgId(),
    key: bytea("key").notNull(),
    fromRef: text("from_ref").notNull(),
    toRef: text("to_ref").notNull(),
    rel: text("rel").notNull(),
    relClass: text("rel_class").notNull(),
    tier: text("tier").notNull(),
    confidence: real("confidence"),
    origin: text("origin").notNull(),
    basis: text("basis").notNull(),
    eventId: text("event_id"),
    seq: seq(),
    untilSeq: untilSeq(),
  },
  (table) => [
    primaryKey({ columns: [table.orgId, table.key, table.seq] }),
    supersedableRange("edges_range_check", table.seq, table.untilSeq),
    oneOf("edges_rel_class_check", table.relClass, RelationClass.literals),
    oneOf("edges_tier_check", table.tier, LinkTier.literals),
    oneOf("edges_origin_check", table.origin, ["envelope", "log"]),
    check("edges_confidence_check", unitInterval(table.confidence)),
    uniqueIndex("edges_current_idx")
      .on(table.orgId, table.key)
      .where(isNull(table.untilSeq)),
    index("edges_from_idx")
      .on(table.orgId, table.fromRef)
      .where(isNull(table.untilSeq)),
    index("edges_to_idx")
      .on(table.orgId, table.toRef)
      .where(isNull(table.untilSeq)),
    index("edges_from_closed_idx")
      .on(table.orgId, table.fromRef, table.seq)
      .where(sql`${table.untilSeq} is not null`),
    index("edges_to_closed_idx")
      .on(table.orgId, table.toRef, table.seq)
      .where(sql`${table.untilSeq} is not null`),
    index("edges_event_idx")
      .on(table.orgId, table.eventId)
      .where(sql`${table.eventId} is not null`),
    index("edges_rejected_pair_idx")
      .on(table.orgId, table.fromRef, table.toRef)
      .where(sql`${table.tier} = 'rejected'`),
  ]
);
