import type { AnySealedTable } from "@avazal/crypto/sealing/sealed-table";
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
];
