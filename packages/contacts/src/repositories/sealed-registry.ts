import type { AnySealedTable } from "@avazal/crypto/sealed-table";
import { CalendarCalendars, CalendarEventsTable } from "./sealed-calendar";
import {
  ContactEmails,
  ContactInteractions,
  Contacts,
  PeopleProfiles,
} from "./sealed-tables";

export const ContactsSealedTables: readonly AnySealedTable[] = [
  Contacts,
  ContactEmails,
  ContactInteractions,
  PeopleProfiles,
  CalendarCalendars,
  CalendarEventsTable,
];
