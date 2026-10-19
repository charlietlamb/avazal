import type { OutgoingMessage } from "@avazal/mail/mail-provider";
import type { ComposeFields } from "@avazal/schema/mail-ai";
import { parseAddress } from "./address";
import { formatAddress } from "./recipients";
import { withSignature } from "./reply-message";

const EMAIL =
  /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:".]+$/;

const recipientsOf = (fields: ComposeFields) => [
  ...fields.to,
  ...fields.cc,
  ...fields.bcc,
];

const isValidRecipient = (entry: string) =>
  EMAIL.test(parseAddress(entry).email);

export type RecipientCheck =
  | { readonly _tag: "Valid" }
  | { readonly _tag: "Invalid"; readonly invalid: readonly string[] };

export const checkRecipients = (fields: ComposeFields): RecipientCheck => {
  const recipients = recipientsOf(fields);
  const invalid = recipients.filter((entry) => !isValidRecipient(entry));
  return recipients.length === 0 || invalid.length > 0
    ? { _tag: "Invalid", invalid }
    : { _tag: "Valid" };
};

const addressHeader = (entries: readonly string[]) =>
  entries.map((entry) => formatAddress(parseAddress(entry))).join(", ");

export const composeMessage = (
  fields: ComposeFields,
  signature: string | null
): OutgoingMessage => ({
  to: addressHeader(fields.to),
  ...(fields.cc.length === 0 ? {} : { cc: addressHeader(fields.cc) }),
  ...(fields.bcc.length === 0 ? {} : { bcc: addressHeader(fields.bcc) }),
  subject: fields.subject.trim(),
  text: withSignature(fields.body, signature),
});
