import { instant, oneOf } from "@avazal/accounts/tables/columns";
import { PresenceState } from "@avazal/schema/chat/chat";
import { boolean, index, pgTable, primaryKey, text } from "drizzle-orm/pg-core";
import { organizationId, sameTenant } from "../columns";
import { chatWorkspace } from "./workspaces";

export const chatPresence = pgTable(
  "chat_presence",
  {
    workspaceId: text("workspace_id").notNull(),
    memberExternalId: text("member_external_id").notNull(),
    organizationId: organizationId(),
    avazalSeenAt: instant("avazal_seen_at"),
    providerState: text("provider_state"),
    providerCheckedAt: instant("provider_checked_at"),
    inCall: boolean("in_call").notNull().default(false),
    dndUntil: instant("dnd_until"),
    dndScheduleStart: instant("dnd_schedule_start"),
    dndScheduleEnd: instant("dnd_schedule_end"),
    dndScheduleObservedAt: instant("dnd_schedule_observed_at"),
    dndSnoozeObservedAt: instant("dnd_snooze_observed_at"),
    watchUntil: instant("watch_until"),
  },
  (table) => [
    primaryKey({ columns: [table.workspaceId, table.memberExternalId] }),
    sameTenant(
      "chat_presence_workspace_fk",
      [table.workspaceId, table.organizationId],
      [chatWorkspace.id, chatWorkspace.organizationId]
    ),
    index("chat_presence_watch_idx").on(table.workspaceId, table.watchUntil),
    oneOf(
      "chat_presence_provider_state_check",
      table.providerState,
      PresenceState.literals
    ),
  ]
);
