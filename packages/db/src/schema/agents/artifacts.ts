import {
  type ArtifactId,
  ArtifactKind,
} from "@avazal/schema/agents/runs/artifacts";
import { index, pgTable, text } from "drizzle-orm/pg-core";
import { instant, oneOf, organizationId } from "../columns";
import { sealed } from "../crypto/columns";
import { agentRun } from "./coding-agents";

export const agentArtifact = pgTable(
  "agent_artifacts",
  {
    id: text("id").$type<ArtifactId>().primaryKey(),
    organizationId: organizationId(),
    runId: text("run_id")
      .notNull()
      .references(() => agentRun.id, { onDelete: "cascade" }),
    conversationId: text("conversation_id"),
    threadRootId: text("thread_root_id"),
    kind: text("kind").$type<ArtifactKind>().notNull(),
    title: sealed("title").notNull(),
    items: sealed("items").notNull(),
    createdAt: instant("created_at").notNull(),
  },
  (table) => [
    index("agent_artifacts_run_idx").on(table.runId, table.createdAt),
    oneOf("agent_artifacts_kind_check", table.kind, ArtifactKind.literals),
  ]
);
