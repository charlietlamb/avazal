import type { AnySealedTable } from "@avazal/crypto/sealed-table";
import { CalendarCalendars, CalendarEventsTable } from "./sealed-calendar";

export const CalendarSealedTables: readonly AnySealedTable[] = [
  CalendarCalendars,
  CalendarEventsTable,
];
