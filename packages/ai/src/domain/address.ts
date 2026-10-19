import type { Address } from "./facts";

const ANGLE_ADDRESS = /^(.*?)\s*<([^>]+)>\s*$/;
const LIST_SEPARATOR = /,(?=(?:[^"]*"[^"]*")*[^"]*$)/;
const SURROUNDING_QUOTES = /^"(.*)"$/;

export const parseAddress = (header: string): Address => {
  const trimmed = header.trim();
  const match = trimmed.match(ANGLE_ADDRESS);
  if (!match) {
    return { email: trimmed.toLowerCase() };
  }
  const name = (match[1] ?? "").trim().replace(SURROUNDING_QUOTES, "$1");
  const email = (match[2] ?? "").trim().toLowerCase();
  return name === "" ? { email } : { email, name };
};

export const parseAddressList = (header: string): readonly Address[] =>
  header
    .split(LIST_SEPARATOR)
    .map((part) => part.trim())
    .filter((part) => part !== "")
    .map(parseAddress);

export const displayName = (address: Address) => address.name ?? address.email;
