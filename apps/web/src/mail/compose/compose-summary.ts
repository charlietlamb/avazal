import { draftPreview } from "@avazal/schema/mail/ai";
import type { ComposeInput } from "@/mail/compose/compose-saver";
import { displayName } from "@/mail/compose/recipients/addresses";
import { displaySubject } from "@/mail/threads/thread-row-text";

export interface ComposeSummary {
  readonly preview: string;
  readonly subject: string;
  readonly to: string;
}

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
  to: recipientsLabel(draft.to.map(displayName)),
  subject: displaySubject(draft.subject),
  preview: draftPreview(draft.body),
});
