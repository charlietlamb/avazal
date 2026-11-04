import { orgScope } from "@avazal/crypto/scope";
import { sealedTable } from "@avazal/crypto/sealed-table";
import { calendarHold } from "@avazal/db/schema";
import { Schema } from "effect";

export const CalendarHolds = sealedTable(calendarHold, {
  scope: ["organizationId", orgScope],
  rowId: ["id"],
  cells: { label: Schema.String },
});
