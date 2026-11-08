import {
  type RecipientMessage,
  recipientLines,
  replyRecipients,
} from "@avazal/mail/domain/replies/reply-recipients";
import type { DraftRecipients } from "@avazal/schema/mail/ai";
import { parseAddress } from "@avazal/schema/mail/sending/recipient";

export interface RecipientSource {
  readonly draft: { readonly recipients: DraftRecipients | null };
  readonly messages: readonly RecipientMessage[];
  readonly ownAddresses: readonly string[];
}

export const draftRecipients = ({
  draft,
  messages,
  ownAddresses,
}: RecipientSource): DraftRecipients =>
  draft.recipients ?? recipientLines(replyRecipients(ownAddresses, messages));

export const recipientEmails = (recipients: DraftRecipients) => [
  ...new Set(
    [...recipients.to, ...recipients.cc].map((line) => parseAddress(line).email)
  ),
];
