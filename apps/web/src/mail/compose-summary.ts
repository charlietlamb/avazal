import { draftPreview } from "@avazal/schema/mail-ai";
import { parseAddress } from "@/mail/addresses";
import type { ComposeInput } from "@/mail/compose-saver";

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
  subject: draft.subject.trim() || "(no subject)",
  preview: draftPreview(draft.body),
});
