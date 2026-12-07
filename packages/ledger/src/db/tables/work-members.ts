import { oneOf } from "@avazal/accounts/tables/columns";
import { bytea } from "@avazal/db-client/columns";
import { sql } from "drizzle-orm";
import {
  index,
  primaryKey,
  real,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { MemberKind } from "../../schema/work";
import { forwardRange, isNull, orgId, seq, untilSeq } from "../columns";
import { ledger } from "../ledger-schema";

export const workMembers = ledger.table(
  "work_members",
  {
    orgId: orgId(),
    subject: text("subject").notNull(),
    workId: text("work_id").notNull(),
    kind: text("kind").notNull(),
    viaKey: bytea("via_key"),
    confidence: real("confidence"),
    seq: seq(),
    untilSeq: untilSeq(),
  },
  (table) => [
    forwardRange("work_members_range_check", table.seq, table.untilSeq),
    primaryKey({
      columns: [table.orgId, table.subject, table.workId, table.seq],
    }),
    oneOf("work_members_kind_check", table.kind, MemberKind.literals),
    uniqueIndex("work_members_part_of_idx")
      .on(table.orgId, table.subject)
      .where(sql`${table.kind} = 'part_of' and ${isNull(table.untilSeq)}`),
    index("work_members_work_idx").on(table.orgId, table.workId, table.subject),
    index("work_members_seq_idx").on(table.orgId, table.seq),
  ]
);
