import type { AnySealedTable } from "@avazal/crypto/sealing/sealed-table";
import { CalendarHolds } from "./sealed-holds";

export const SchedulingSealedTables: readonly AnySealedTable[] = [
  CalendarHolds,
];
