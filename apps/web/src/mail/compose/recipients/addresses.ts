import {
  formatAddress as formatParsedAddress,
  type ParsedAddress,
  parseAddress as parseHeader,
  parseAddressList as parseHeaderList,
} from "@avazal/schema/mail/sending/recipient";

export interface Address {
  readonly email: string;
  readonly name: string;
}

const WHITESPACE = /\s+/;

const localPart = (email: string) => email.split("@")[0] ?? email;

const withName = ({ email, name }: ParsedAddress): Address => ({
  email,
  name: name ?? localPart(email),
});

export const parseAddress = (raw: string): Address =>
  withName(parseHeader(raw));

export const formatAddress = ({ name, email }: Address) =>
  formatParsedAddress(
    name === "" || name === localPart(email) ? { email } : { email, name }
  );

export const parseAddressList = (raw: string): readonly Address[] =>
  parseHeaderList(raw).map(withName);

// `from` is usually already a display name; parsing a bare name as an
// address would lowercase it.
export const senderName = (from: string, fromEmail: string) => {
  const { email, name } = parseHeader(from);
  if (name !== undefined) {
    return name;
  }
  const plain = email.includes("@") ? localPart(email) : from.trim();
  return plain || localPart(fromEmail);
};

export const firstName = (name: string) => name.split(WHITESPACE)[0] ?? name;

export const displayName = (address: string) => {
  const { name, email } = parseAddress(address);
  return name || email;
};

export const recipientNames = (addresses: readonly string[]) =>
  addresses.map(displayName).join(", ");
