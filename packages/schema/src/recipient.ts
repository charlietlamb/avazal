import { Schema } from "effect";

export interface ParsedAddress {
  readonly email: string;
  readonly name?: string;
}

const ANGLE_ADDRESS = /^(.*?)\s*<([^>]+)>\s*$/;
const LIST_SEPARATOR = /,(?=(?:[^"]*"[^"]*")*[^"]*$)/;
const SURROUNDING_QUOTES = /^"(.*)"$/;
const NEEDS_QUOTES = /[",;<>@()[\]\\:]/;
const SINGLE_ADDRESS =
  /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:".]+$/;

export const parseAddress = (header: string): ParsedAddress => {
  const trimmed = header.trim();
  const match = trimmed.match(ANGLE_ADDRESS);
  if (!match) {
    return { email: trimmed.toLowerCase() };
  }
  const name = (match[1] ?? "").trim().replace(SURROUNDING_QUOTES, "$1");
  const email = (match[2] ?? "").trim().toLowerCase();
  return name === "" ? { email } : { email, name };
};

export const parseAddressList = (header: string): readonly ParsedAddress[] =>
  header
    .split(LIST_SEPARATOR)
    .map((part) => part.trim())
    .filter((part) => part !== "")
    .map(parseAddress);

export const formatAddress = (address: ParsedAddress) => {
  if (address.name === undefined) {
    return address.email;
  }
  const name = NEEDS_QUOTES.test(address.name)
    ? `"${address.name.replaceAll('"', "'")}"`
    : address.name;
  return `${name} <${address.email}>`;
};

export const EmailAddress = Schema.compose(Schema.Trim, Schema.Lowercase).pipe(
  Schema.pattern(SINGLE_ADDRESS, {
    message: () => "Expected a single email address",
  }),
  Schema.brand("EmailAddress")
);
export type EmailAddress = typeof EmailAddress.Type;

export const isSendableAddress = (line: string) =>
  SINGLE_ADDRESS.test(parseAddress(line).email);

export const RecipientLine = Schema.String.pipe(
  Schema.filter(isSendableAddress, {
    message: () => "Expected a single email address",
  })
);

export const Recipient = Schema.Struct({
  email: EmailAddress,
  name: Schema.optional(Schema.String),
});
export type Recipient = typeof Recipient.Type;

export const RecipientInput = Schema.transform(Schema.String, Recipient, {
  strict: true,
  decode: parseAddress,
  encode: formatAddress,
});
