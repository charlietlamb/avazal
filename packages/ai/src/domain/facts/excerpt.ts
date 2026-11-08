import { neutralizeInstructions } from "../prompts/neutralize";

const QUOTE_HEADER = /^on\s.+wrote:\s*$/i;
const WRAPPED_QUOTE_HEADER = /^on\s.+$/i;
const WROTE_LINE = /^.*wrote:\s*$/i;
const ORIGINAL_MESSAGE =
  /^-{2,}\s*(original message|forwarded message)\s*-{2,}$/i;
const OUTLOOK_DIVIDER = /^_{10,}$/;
const SIGNATURE_DELIMITER = /^--\s*$/;
const MOBILE_SIGNATURE = /^sent from my \w+/i;
const BLANK_RUNS = /\n{3,}/g;
const TRAILING_WORD = /\s+\S*$/;

const isQuoteStart = (line: string, next: string | undefined) =>
  QUOTE_HEADER.test(line) ||
  (WRAPPED_QUOTE_HEADER.test(line) &&
    next !== undefined &&
    WROTE_LINE.test(next)) ||
  ORIGINAL_MESSAGE.test(line) ||
  OUTLOOK_DIVIDER.test(line);

const isSignatureStart = (line: string) =>
  SIGNATURE_DELIMITER.test(line) || MOBILE_SIGNATURE.test(line);

export const stripQuotedAndSignature = (body: string) => {
  const lines = body.replace(/\r\n?/g, "\n").split("\n");
  const kept: string[] = [];
  for (const [index, raw] of lines.entries()) {
    const line = raw.trim();
    if (
      isQuoteStart(line, lines[index + 1]?.trim()) ||
      isSignatureStart(line)
    ) {
      break;
    }
    if (!line.startsWith(">")) {
      kept.push(raw.trimEnd());
    }
  }
  return kept.join("\n").replace(BLANK_RUNS, "\n\n").trim();
};

export const truncate = (text: string, maxChars: number) => {
  if (text.length <= maxChars) {
    return text;
  }
  const cut = text.slice(0, maxChars).replace(TRAILING_WORD, "");
  return `${cut === "" ? text.slice(0, maxChars) : cut}…`;
};

export const excerpt = (body: string, maxChars: number) =>
  truncate(neutralizeInstructions(stripQuotedAndSignature(body)), maxChars);
