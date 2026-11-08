import { mailScope } from "@avazal/crypto/scopes/scope";
import { sealedTable } from "@avazal/crypto/sealing/sealed-table";
import { mailComposeDraft, mailDraft } from "@avazal/db/schema";
import {
  ProposedSlots,
  StoredAcceptance,
} from "@avazal/schema/calendar/meeting";
import { DraftRecipients, DraftStatus } from "@avazal/schema/mail/ai";
import { Attachment } from "@avazal/schema/mail/content/attachment";
import { Schema } from "effect";

export const MailDrafts = sealedTable(mailDraft, {
  scope: ["accountId", mailScope],
  rowId: ["id"],
  cells: {
    status: DraftStatus,
    editedBody: Schema.NullOr(Schema.String),
    attachments: Schema.Array(Attachment),
    recipients: Schema.NullOr(DraftRecipients),
    proposedSlots: Schema.NullOr(ProposedSlots),
    acceptance: Schema.NullOr(StoredAcceptance),
  },
});

const Addresses = Schema.Array(Schema.String);

export const ComposeDrafts = sealedTable(mailComposeDraft, {
  scope: ["accountId", mailScope],
  rowId: ["id"],
  cells: {
    to: Addresses,
    cc: Addresses,
    bcc: Addresses,
    subject: Schema.String,
    body: Schema.String,
    fromAddress: Schema.NullOr(Schema.String),
    attachments: Schema.Array(Attachment),
  },
});
