import { pgTable, text } from "drizzle-orm/pg-core";
import { instant } from "../columns";

/* One row per one-time data job; completed_at marks it done for good. */
export const maintenanceRun = pgTable("maintenance_runs", {
  name: text("name").primaryKey(),
  startedAt: instant("started_at").notNull(),
  completedAt: instant("completed_at"),
});
