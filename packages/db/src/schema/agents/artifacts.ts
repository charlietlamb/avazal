import { instant, oneOf } from "@avazal/accounts/tables/columns";
import { user } from "@avazal/accounts/tables/users";
import {
  type ArtifactId,
  ArtifactKind,
  ArtifactVisibility,
} from "@avazal/schema/agents/runs/artifacts";
import type { UserId } from "@avazal/schema/principal";
import { index, pgTable, text } from "drizzle-orm/pg-core";
import { organizationId } from "../columns";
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
    ownerId: text("owner_id")
      .$type<UserId>()
      .references(() => user.id, { onDelete: "set null" }),
    visibility: text("visibility")
      .$type<ArtifactVisibility>()
      .notNull()
      .default("org"),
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
    oneOf(
      "agent_artifacts_visibility_check",
      table.visibility,
      ArtifactVisibility.literals
    ),
  ]
);
