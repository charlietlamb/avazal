import {
  resolveRecipient,
  withRecipient,
} from "@/mail/compose/compose-recipients";
import type { ComposeInput } from "@/mail/compose/compose-saver";
import { addressProblem } from "@/mail/compose/recipients/address-problem";
import type { Address } from "@/mail/compose/recipients/addresses";

export const RECIPIENT_ROWS = ["to", "cc", "bcc"] as const;
export type RecipientRow = (typeof RECIPIENT_ROWS)[number];

export const RECIPIENT_LABELS: Record<RecipientRow, string> = {
  to: "To",
  cc: "Cc",
  bcc: "Bcc",
};

export type TypedRecipients = Readonly<Record<RecipientRow, string>>;

export const NO_TYPED: TypedRecipients = { to: "", cc: "", bcc: "" };

export interface ComposeValues extends ComposeInput {
  readonly typed: TypedRecipients;
}

export type SendPlan =
  | { readonly kind: "ready"; readonly fields: ComposeInput }
  | {
      readonly kind: "blocked";
      readonly message: string;
      readonly row: RecipientRow;
    };

export const hasAddressProblem = ({ typed }: ComposeValues) =>
  RECIPIENT_ROWS.some((row) => addressProblem(typed[row]) !== null);

export const unknownRecipient = (text: string) =>
  `Couldn't find “${text.trim()}”. Type an email address, or the name of someone you've emailed.`;

export const composeFields = ({
  from,
  to,
  cc,
  bcc,
  subject,
  body,
  attachments = [],
}: ComposeValues): ComposeInput => ({
  from,
  to,
  cc,
  bcc,
  subject,
  body,
  attachments,
});

export type RecipientLists<Row extends RecipientRow> = Readonly<
  Record<Row, readonly string[]>
>;

export type RecipientPlan<Row extends RecipientRow> =
  | { readonly kind: "ready"; readonly lists: RecipientLists<Row> }
  | { readonly kind: "blocked"; readonly message: string; readonly row: Row };

export const commitTyped = <Row extends RecipientRow>(
  rows: readonly (Row | "to")[],
  lists: RecipientLists<Row | "to">,
  typed: Readonly<Record<Row | "to", string>>,
  known: readonly Address[]
): RecipientPlan<Row | "to"> => {
  let committed = lists;
  for (const row of rows) {
    const text = typed[row];
    if (text.trim() !== "") {
      const contact = resolveRecipient(text, known);
      if (contact === null) {
        return { kind: "blocked", message: unknownRecipient(text), row };
      }
      committed = {
        ...committed,
        [row]: withRecipient(committed[row], contact),
      };
    }
  }
  if (committed.to.length === 0) {
    return { kind: "blocked", message: "Add a recipient in To.", row: "to" };
  }
  return { kind: "ready", lists: committed };
};

export const planSend = (
  values: ComposeValues,
  known: readonly Address[]
): SendPlan => {
  const fields = composeFields(values);
  const plan = commitTyped(RECIPIENT_ROWS, fields, values.typed, known);
  return plan.kind === "ready"
    ? { kind: "ready", fields: { ...fields, ...plan.lists } }
    : plan;
};
