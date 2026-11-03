import { draftPreview } from "@avazal/schema/mail-ai";
import { parseAddress } from "@/mail/addresses";
import type { ComposeInput } from "@/mail/compose-saver";
import { displaySubject } from "@/mail/thread-row-text";

export interface ComposeSummary {
  readonly preview: string;
  readonly subject: string;
  readonly to: string;
}

export const recipientName = (recipient: string) => {
  const address = parseAddress(recipient);
  return address.name || address.email;
};

const recipientsLabel = (names: readonly string[]) => {
  const [first] = names;
  if (first === undefined) {
    return "No recipients";
  }
  return names.length === 1
    ? `To ${first}`
    : `To ${first} +${names.length - 1}`;
};

export const summarizeCompose = (draft: ComposeInput): ComposeSummary => ({
  to: recipientsLabel(draft.to.map(recipientName)),
  subject: displaySubject(draft.subject),
  preview: draftPreview(draft.body),
});
