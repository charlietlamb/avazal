import { and, eq, type SQLWrapper } from "drizzle-orm";
import {
  bigint,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
} from "drizzle-orm/pg-core";
import { instant, organizationId, sameTenant } from "../columns";
import { chatWorkspace } from "./workspaces";

export const CHAT_WORKSPACE_RESOURCE = "workspace";

export const chatSyncState = pgTable(
  "chat_sync_states",
  {
    workspaceId: text("workspace_id").notNull(),
    resource: text("resource").notNull(),
    organizationId: organizationId(),
    cursor: jsonb("cursor"),
    backfillPageToken: text("backfill_page_token"),
    backfillCompletedAt: instant("backfill_completed_at"),
    backfillProgressAt: instant("backfill_progress_at"),
    backfillClaimedBy: text("backfill_claimed_by"),
    watchExpiresAt: instant("watch_expires_at"),
    liveSince: instant("live_since"),
    lastEventSeq: bigint("last_event_seq", { mode: "number" })
      .notNull()
      .default(0),
    lastSyncedAt: instant("last_synced_at"),
    tokenFailures: integer("token_failures").notNull().default(0),
    tokenFailingSince: instant("token_failing_since"),
    updatedAt: instant("updated_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.workspaceId, table.resource] }),
    sameTenant(
      "chat_sync_states_workspace_fk",
      [table.workspaceId, table.organizationId],
      [chatWorkspace.id, chatWorkspace.organizationId]
    ),
  ]
);

export const chatWorkspaceSyncRow = (workspaceId: SQLWrapper | string) =>
  and(
    eq(chatSyncState.workspaceId, workspaceId),
    eq(chatSyncState.resource, CHAT_WORKSPACE_RESOURCE)
  );
