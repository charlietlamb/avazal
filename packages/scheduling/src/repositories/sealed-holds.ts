import { orgScope } from "@avazal/crypto/scopes/scope";
import { sealedTable } from "@avazal/crypto/sealing/sealed-table";
import { calendarHold } from "@avazal/db/schema";
import { Schema } from "effect";

export const CalendarHolds = sealedTable(calendarHold, {
  scope: ["organizationId", orgScope],
  rowId: ["id"],
  cells: { label: Schema.String },
});
