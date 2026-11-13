import { AgentsSealedTables } from "@avazal/agents/repositories/sealed-rows";
import { AiSealedTables } from "@avazal/ai/repositories/sealing/sealed-registry";
import { AuthSealedTables } from "@avazal/auth/repositories/sealed-registry";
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

export const SealedTablesRegistry = sealedRegistry(
  [
    ...DocumentSealedTables,
    ...ChatSealedTables,
    ...MailSealedTables,
    ...DeliverabilitySealedTables,
    ...AiSealedTables,
    ...ContactsSealedTables,
    ...CalendarSealedTables,
    ...AuthSealedTables,
    ...AgentsSealedTables,
  ],
  [...MailSealedBlobs, ...DocumentSealedBlobs]
);
