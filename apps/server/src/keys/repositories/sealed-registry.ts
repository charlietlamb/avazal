import { AiSealedTables } from "@avazal/ai/repositories/sealing/sealed-registry";
import { CalendarSealedTables } from "@avazal/calendar/repositories/sealed-registry";
import { ChatSealedTables } from "@avazal/chat/repositories/sealing/sealed-registry";
import { ContactsSealedTables } from "@avazal/contacts/repositories/sealing/sealed-registry";
import { sealedRegistry } from "@avazal/crypto/sealing/sealed-registry";
import { DeliverabilitySealedTables } from "@avazal/deliverability/repositories/sealed-registry";
import {
  DocumentSealedBlobs,
  DocumentSealedTables,
} from "@avazal/documents/repositories/sealed-registry";
import {
  MailSealedBlobs,
  MailSealedTables,
} from "@avazal/mail/repositories/sealing/sealed-registry";
import { SchedulingSealedTables } from "@avazal/scheduling/repositories/sealed-registry";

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
