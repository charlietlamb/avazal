import { bigint, text } from "drizzle-orm/pg-core";
import { ledger } from "../ledger-schema";

export const watermarks = ledger.table("watermarks", {
  orgId: text("org_id").primaryKey(),
  seq: bigint("seq", { mode: "number" }).notNull().default(0),
});
