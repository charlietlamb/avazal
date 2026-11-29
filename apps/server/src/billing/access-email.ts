import { domainToASCII } from "node:url";

export const normalizeEmail = (email: string) => {
  const trimmed = email.trim().toLowerCase();
  const at = trimmed.lastIndexOf("@");
  const domain = domainToASCII(trimmed.slice(at + 1));
  return domain === "" ? trimmed : `${trimmed.slice(0, at)}@${domain}`;
};
