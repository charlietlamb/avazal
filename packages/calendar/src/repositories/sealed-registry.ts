import type { AnySealedTable } from "@avazal/crypto/sealing/sealed-table";
import { CalendarCalendars, CalendarEventsTable } from "./sealed-calendar";

export const CalendarSealedTables: readonly AnySealedTable[] = [
  CalendarCalendars,
  CalendarEventsTable,
];
