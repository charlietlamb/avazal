import { RecipientLine } from "@avazal/schema/mail/sending/recipient";
import { Schema } from "effect";

const isRecipientLine = Schema.is(RecipientLine);
const DOMAIN_ENDING = /\.[^.]+$/;

export const addressProblem = (text: string): string | null => {
  const address = text.trim();
  const at = address.indexOf("@");
  if (at === -1 || isRecipientLine(address)) {
    return null;
  }
  const domain = address.slice(at + 1);
  if (at === 0) {
    return "Missing the name before the @";
  }
  if (domain === "") {
    return "Missing the part after the @";
  }
  return DOMAIN_ENDING.test(domain)
    ? "That doesn't look like an email address"
    : "Missing the ending, like .co";
};
