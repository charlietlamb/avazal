import type { ComposeFields } from "@avazal/schema/mail-ai";
import type { Address } from "@/mail/addresses";
import { resolveRecipient, withRecipient } from "@/mail/compose-recipients";

export const RECIPIENT_ROWS = ["to", "cc", "bcc"] as const;
export type RecipientRow = (typeof RECIPIENT_ROWS)[number];

export type TypedRecipients = Readonly<Record<RecipientRow, string>>;

export const NO_TYPED: TypedRecipients = { to: "", cc: "", bcc: "" };

export interface ComposeValues extends ComposeFields {
  readonly typed: TypedRecipients;
}

export type SendPlan =
  | { readonly kind: "ready"; readonly fields: ComposeFields }
  | {
      readonly kind: "blocked";
      readonly message: string;
      readonly row: RecipientRow;
    };

export const unknownRecipient = (text: string) =>
  `Couldn't find “${text.trim()}”. Type an email address, or the name of someone you've emailed.`;

export const composeFields = ({
  to,
  cc,
  bcc,
  subject,
  body,
}: ComposeValues): ComposeFields => ({ to, cc, bcc, subject, body });

export const planSend = (
  values: ComposeValues,
  known: readonly Address[]
): SendPlan => {
  let fields = composeFields(values);
  for (const row of RECIPIENT_ROWS) {
    const text = values.typed[row];
    if (text.trim() !== "") {
      const contact = resolveRecipient(text, known);
      if (contact === null) {
        return { kind: "blocked", message: unknownRecipient(text), row };
      }
      fields = { ...fields, [row]: withRecipient(fields[row], contact) };
    }
  }
  if (RECIPIENT_ROWS.every((row) => fields[row].length === 0)) {
    return { kind: "blocked", message: "Add a recipient.", row: "to" };
  }
  return { kind: "ready", fields };
};
