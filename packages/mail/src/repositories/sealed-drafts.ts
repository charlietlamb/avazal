import { mailScope } from "@avazal/crypto/scope";
import { sealedTable } from "@avazal/crypto/sealed-table";
import { mailComposeDraft, mailDraft } from "@avazal/db/schema";
import { Attachment } from "@avazal/schema/attachment";
import { DraftRecipients, DraftStatus } from "@avazal/schema/mail-ai";
import { ProposedSlots, StoredAcceptance } from "@avazal/schema/meeting";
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
