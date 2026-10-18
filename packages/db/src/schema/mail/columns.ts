import { text, timestamp } from "drizzle-orm/pg-core";
import { organization } from "../auth/organizations";

export const organizationId = () =>
  text("organization_id")
    .notNull()
    .references(() => organization.id, { onDelete: "cascade" });

export const instant = (name: string) =>
  timestamp(name, { withTimezone: true, mode: "date" });
