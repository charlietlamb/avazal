export interface Address {
  readonly email: string;
  readonly name: string;
}

const ANGLE_ADDRESS = /^(.*)<([^>]+)>\s*$/;
const SURROUNDING_QUOTES = /^["']|["']$/g;
const WHITESPACE = /\s+/;

const localPart = (email: string) => email.split("@")[0] ?? email;

export const parseAddress = (raw: string): Address => {
  const trimmed = raw.trim();
  const match = ANGLE_ADDRESS.exec(trimmed);
  if (!match) {
    return { email: trimmed.toLowerCase(), name: localPart(trimmed) };
  }
  const email = (match[2] ?? "").trim().toLowerCase();
  const name = (match[1] ?? "").trim().replace(SURROUNDING_QUOTES, "").trim();
  return { email, name: name || localPart(email) };
};

const splitList = (raw: string) => {
  const parts: string[] = [];
  let current = "";
  let quoted = false;
  for (const character of raw) {
    if (character === '"') {
      quoted = !quoted;
    }
    if (character === "," && !quoted) {
      parts.push(current);
      current = "";
    } else {
      current += character;
    }
  }
  parts.push(current);
  return parts.filter((part) => part.trim().length > 0);
};

const NEEDS_QUOTES = /[",;<>@()[\]\\:]/;

export const formatAddress = ({ name, email }: Address) => {
  if (name === "" || name === localPart(email)) {
    return email;
  }
  const quoted = NEEDS_QUOTES.test(name)
    ? `"${name.replaceAll('"', "'")}"`
    : name;
  return `${quoted} <${email}>`;
};

export const parseAddressList = (raw: string): readonly Address[] =>
  splitList(raw).map(parseAddress);

export const senderName = (from: string, fromEmail: string) => {
  const name = parseAddress(from).name;
  return name || localPart(fromEmail);
};

export const firstName = (name: string) => name.split(WHITESPACE)[0] ?? name;

export const displayName = (address: string) => {
  const { name, email } = parseAddress(address);
  return name || email;
};

export const recipientNames = (addresses: readonly string[]) =>
  addresses.map(displayName).join(", ");
