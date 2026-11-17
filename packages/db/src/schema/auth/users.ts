import { boolean, pgTable, text } from "drizzle-orm/pg-core";
import { instant } from "../columns";

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull(),
  image: text("image"),
  timeZone: text("time_zone"),
  deletionRequestedAt: instant("deletion_requested_at"),
  createdAt: instant("created_at").notNull(),
  updatedAt: instant("updated_at").notNull(),
});
