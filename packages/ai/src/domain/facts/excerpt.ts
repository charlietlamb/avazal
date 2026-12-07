import { stripQuotedAndSignature } from "@avazal/schema/mail/content/quoted";
import { neutralizeInstructions } from "../prompts/neutralize";

const TRAILING_WORD = /\s+\S*$/;

export const truncate = (text: string, maxChars: number) => {
  if (text.length <= maxChars) {
    return text;
  }
  const cut = text.slice(0, maxChars).replace(TRAILING_WORD, "");
  return `${cut === "" ? text.slice(0, maxChars) : cut}…`;
};

export const excerpt = (body: string, maxChars: number) =>
  truncate(neutralizeInstructions(stripQuotedAndSignature(body)), maxChars);
