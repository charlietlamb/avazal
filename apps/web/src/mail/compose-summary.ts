import type { ComposeFields } from "@avazal/schema/mail-ai";
import { parseAddress } from "@/mail/addresses";

export interface ComposeSummary {
  readonly preview: string;
  readonly subject: string;
  readonly to: string;
}

const LINE_BREAK = /\n/;

export const recipientName = (recipient: string) => {
  const address = parseAddress(recipient);
  return address.name || address.email;
};

export const summarizeCompose = (draft: ComposeFields): ComposeSummary => {
  const names = draft.to.map(recipientName).join(", ");
  return {
    to: names ? `To: ${names}` : "No recipients",
    subject: draft.subject.trim() || "(no subject)",
    preview:
      draft.body
        .split(LINE_BREAK)
        .map((line) => line.trim())
        .find((line) => line.length > 0) ?? "",
  };
};
