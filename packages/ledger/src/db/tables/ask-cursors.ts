import { bigint, text } from "drizzle-orm/pg-core";
import { ledger } from "../ledger-schema";

export const askCursors = ledger.table("ask_cursors", {
  orgId: text("org_id").primaryKey(),
  seq: bigint("seq", { mode: "number" }).notNull().default(0),
  epoch: bigint("epoch", { mode: "number" }).notNull().default(0),
});
