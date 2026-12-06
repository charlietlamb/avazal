import { bytea } from "@avazal/db-client/columns";
import { check, primaryKey, real, text } from "drizzle-orm/pg-core";
import { orgId, seq, unitInterval } from "../columns";
import { ledger } from "../ledger-schema";

export const askLabels = ledger.table(
  "ask_labels",
  {
    orgId: orgId(),
    eventId: text("event_id").notNull(),
    question: text("question").notNull(),
    versionHash: bytea("version_hash").notNull(),
    p: real("p").notNull(),
    subjectAskId: text("subject_ask_id"),
    model: text("model").notNull(),
    policyVersion: text("policy_version").notNull(),
    seq: seq(),
  },
  (table) => [
    primaryKey({
      columns: [table.orgId, table.eventId, table.question, table.versionHash],
    }),
    check("ask_labels_p_check", unitInterval(table.p)),
  ]
);
