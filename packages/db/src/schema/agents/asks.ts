import { instant, oneOf } from "@avazal/accounts/tables/columns";
import { AskStatus } from "@avazal/schema/agents/runs/decisions-api";
import {
  boolean,
  index,
  pgTable,
  text,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { organizationId } from "../columns";
import { lookup, sealed } from "../crypto/columns";
import { agentRun } from "./coding-agents";

export const agentAsk = pgTable(
  "agent_asks",
  {
    id: text("id").primaryKey(),
    organizationId: organizationId(),
    runId: text("run_id")
      .notNull()
      .references(() => agentRun.id, { onDelete: "cascade" }),
    question: sealed("question").notNull(),
    action: sealed("action"),
    actionHash: text("action_hash"),
    request: sealed("request"),
    requestLookup: lookup("request_lookup"),
    blocker: boolean("blocker"),
    status: text("status").$type<AskStatus>().notNull(),
    answer: sealed("answer"),
    usedAt: instant("used_at"),
    decidedBy: text("decided_by"),
    decidedAt: instant("decided_at"),
    expiresAt: instant("expires_at").notNull(),
    createdAt: instant("created_at").notNull(),
  },
  (table) => [
    index("agent_asks_status_idx").on(
      table.organizationId,
      table.status,
      table.expiresAt
    ),
    index("agent_asks_run_idx").on(table.runId),
    uniqueIndex("agent_asks_request_idx").on(table.runId, table.requestLookup),
    oneOf("agent_asks_status_check", table.status, AskStatus.literals),
  ]
);
