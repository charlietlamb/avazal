import type { AnySealedTable } from "@avazal/crypto/sealed-table";
import { CalendarHolds } from "./sealed-holds";

export const SchedulingSealedTables: readonly AnySealedTable[] = [
  CalendarHolds,
];
