import { text } from "drizzle-orm/pg-core";
import { cursorColumns } from "../columns";
import { ledger } from "../ledger-schema";

export const linkMarks = ledger.table("link_marks", {
  ...cursorColumns(),
  linkerVersion: text("linker_version"),
});
