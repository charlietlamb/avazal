import { integer, pgTable, text } from "drizzle-orm/pg-core";
import { instant } from "../columns";

export const requestRateLimit = pgTable("request_rate_limits", {
  userId: text("user_id").primaryKey(),
  windowStartedAt: instant("window_started_at").notNull(),
  count: integer("count").notNull(),
});
