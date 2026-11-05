import { AiSealedTables } from "@avazal/ai/sealed-registry";
import { CalendarSealedTables } from "@avazal/calendar/sealed-registry";
import { ChatSealedTables } from "@avazal/chat/sealed-registry";
import { ContactsSealedTables } from "@avazal/contacts/sealed-registry";
import { sealedRegistry } from "@avazal/crypto/sealed-registry";
import { DeliverabilitySealedTables } from "@avazal/deliverability/sealed-registry";
import {
  DocumentSealedBlobs,
  DocumentSealedTables,
} from "@avazal/documents/sealed-registry";
import {
  MailSealedBlobs,
  MailSealedTables,
} from "@avazal/mail/sealed-registry";
import { SchedulingSealedTables } from "@avazal/scheduling/sealed-registry";

export const SealedTablesRegistry = sealedRegistry(
  [
    ...DocumentSealedTables,
    ...ChatSealedTables,
    ...MailSealedTables,
    ...DeliverabilitySealedTables,
    ...AiSealedTables,
    ...ContactsSealedTables,
    ...CalendarSealedTables,
    ...SchedulingSealedTables,
  ],
  [...MailSealedBlobs, ...DocumentSealedBlobs]
);
