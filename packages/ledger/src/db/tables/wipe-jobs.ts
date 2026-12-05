import { instant, oneOf } from "@avazal/accounts/tables/columns";
import {
  foreignKey,
  index,
  integer,
  primaryKey,
  text,
} from "drizzle-orm/pg-core";
import { isPending, lease, orgId } from "../columns";
import { ledger } from "../ledger-schema";
import { erasures } from "./erasures";

export const wipeJobs = ledger.table(
  "wipe_jobs",
  {
    orgId: orgId(),
    sourceId: text("source_id").notNull(),
    scope: text("scope").notNull(),
    key: text("key").notNull(),
    generation: integer("generation").notNull(),
    createdAt: instant("created_at").notNull(),
    doneAt: instant("done_at"),
    ...lease(),
  },
  (table) => [
    primaryKey({
      columns: [
        table.orgId,
        table.sourceId,
        table.scope,
        table.key,
        table.generation,
      ],
    }),
    foreignKey({
      name: "wipe_jobs_erasure_fk",
      columns: [
        table.orgId,
        table.sourceId,
        table.scope,
        table.key,
        table.generation,
      ],
      foreignColumns: [
        erasures.orgId,
        erasures.sourceId,
        erasures.scope,
        erasures.key,
        erasures.generation,
      ],
    }),
    oneOf("wipe_jobs_state_check", table.state, [
      "pending",
      "leased",
      "done",
      "failed",
    ]),
    index("wipe_jobs_pending_idx")
      .on(table.createdAt)
      .where(isPending(table.state)),
  ]
);
