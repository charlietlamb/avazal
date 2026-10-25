import type { SealedBlobs } from "@avazal/crypto/sealed-registry";
import type { AnySealedTable } from "@avazal/crypto/sealed-table";
import { ComposeDrafts, MailDrafts } from "./sealed-drafts";
import { AttachmentObjects } from "./sealed-objects";
import {
  MailBodies,
  MailLabels,
  MailMessages,
  MailOutbox,
  MailThreads,
} from "./sealed-tables";

export const MailSealedTables: readonly AnySealedTable[] = [
  MailMessages,
  MailThreads,
  MailBodies,
  MailOutbox,
  MailLabels,
  MailDrafts,
  ComposeDrafts,
];

export const MailSealedBlobs: readonly SealedBlobs[] = [AttachmentObjects];
