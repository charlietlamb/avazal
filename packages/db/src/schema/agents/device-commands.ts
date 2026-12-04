import { instant, oneOf } from "@avazal/accounts/tables/columns";
import { DEVICE_COMMAND_KINDS } from "@avazal/schema/agents/devices/device-command";
import { sql } from "drizzle-orm";
import { index, pgTable, text } from "drizzle-orm/pg-core";
import { organizationId } from "../columns";
import { sealed } from "../crypto/columns";
import { agentRun } from "./coding-agents";
import { agentDevice } from "./devices";

export const agentDeviceCommand = pgTable(
  "agent_device_commands",
  {
    id: text("id").primaryKey(),
    organizationId: organizationId(),
    deviceId: text("device_id")
      .notNull()
      .references(() => agentDevice.id, { onDelete: "cascade" }),
    runId: text("run_id").references(() => agentRun.id, {
      onDelete: "cascade",
    }),
    kind: text("kind").notNull(),
    payload: sealed("payload").notNull(),
    createdAt: instant("created_at").notNull(),
    claimedAt: instant("claimed_at"),
    doneAt: instant("done_at"),
  },
  (table) => [
    index("agent_device_commands_pending_idx")
      .on(table.deviceId, table.createdAt)
      .where(sql`${table.doneAt} is null`),
    oneOf("agent_device_commands_kind_check", table.kind, DEVICE_COMMAND_KINDS),
  ]
);
