import { instant, oneOf } from "@avazal/accounts/tables/columns";
import { bytea, int4Array } from "@avazal/db-client/columns";
import { sql } from "drizzle-orm";
import { index, primaryKey, text, unique } from "drizzle-orm/pg-core";
import { TimeSource } from "../../schema/ledger-event";
import { nextSeq, orgId } from "../columns";
import { ledger } from "../ledger-schema";
import { ofSource } from "./sources";

export const events = ledger.table(
  "events",
  {
    orgId: orgId(),
    id: text("id").notNull(),
    seq: nextSeq(),
    logicalId: text("logical_id").notNull(),
    versionHash: bytea("version_hash").notNull(),
    sourceId: text("source_id").notNull(),
    keyScope: text("key_scope").notNull(),
    type: text("type").notNull(),
    subject: text("subject").notNull(),
    actor: text("actor"),
    occurredAt: instant("occurred_at").notNull(),
    receivedAt: instant("received_at").notNull(),
    timeSource: text("time_source").notNull(),
    body: bytea("body").notNull(),
    searchTerms: int4Array("search_terms").notNull().default(sql`'{}'::int4[]`),
  },
  (table) => [
    primaryKey({ columns: [table.orgId, table.id] }),
    unique("events_version_key").on(
      table.orgId,
      table.logicalId,
      table.versionHash
    ),
    unique("events_seq_key").on(table.orgId, table.seq),
    ofSource("events_source_fk", table.orgId, table.sourceId),
    oneOf("events_time_source_check", table.timeSource, TimeSource.literals),
    index("events_actor_idx")
      .on(table.orgId, table.actor, table.occurredAt, table.id)
      .where(sql`${table.actor} is not null`),
    index("events_type_idx").on(
      table.orgId,
      table.type.op("text_pattern_ops"),
      table.occurredAt,
      table.id
    ),
    index("events_time_idx").on(table.orgId, table.occurredAt, table.id),
    index("events_feed_idx")
      .on(table.orgId, table.occurredAt, table.id)
      .where(
        sql`not starts_with(${table.type}, 'avazal.work.') and not starts_with(${table.subject}, 'delivery:')`
      ),
    index("events_subject_idx").on(
      table.orgId,
      table.subject,
      table.occurredAt,
      table.id
    ),
    index("events_search_idx").using("gin", table.searchTerms),
    index("events_id_idx").on(table.id),
  ]
);
