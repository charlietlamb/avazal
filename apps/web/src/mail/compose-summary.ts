import type { Draft } from "@avazal/schema/mail";

export interface ComposeSummary {
  readonly preview: string;
  readonly subject: string;
  readonly to: string;
}

const LINE_BREAK = /\n/;

export const summarizeCompose = (draft: Draft): ComposeSummary => {
  const names = draft.to.map((contact) => contact.name).join(", ");
  return {
    to: names ? `To: ${names}` : "No recipients",
    subject: draft.subject?.trim() || "No subject",
    preview:
      draft.body
        .split(LINE_BREAK)
        .map((line) => line.trim())
        .find((line) => line.length > 0) ?? "",
  };
};
