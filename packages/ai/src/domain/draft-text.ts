import { GAP_TOKEN } from "@avazal/schema/mail-ai";

const WHITESPACE = /\s+/g;

const fillGaps = (body: string, values: Readonly<Record<string, string>>) =>
  body.replace(GAP_TOKEN, (token, id: string) => values[id] ?? token);

const normalize = (text: string) => text.replace(WHITESPACE, " ").trim();
const literalParts = (body: string) =>
  body.split(GAP_TOKEN).filter((_, index) => index % 2 === 0);

const matchesWithGaps = (parts: readonly string[], sent: string) => {
  const [first = "", ...rest] = parts;
  const last = rest.pop();
  if (last === undefined) {
    return sent === first;
  }
  if (!sent.startsWith(first)) {
    return false;
  }
  let cursor = first.length;
  for (const part of rest) {
    const found = sent.indexOf(part, cursor + 1);
    if (found === -1) {
      return false;
    }
    cursor = found + part.length;
  }
  return sent.endsWith(last) && sent.length - last.length > cursor;
};

export const sentAsSuggested = (
  draftBody: string,
  gapValues: Readonly<Record<string, string>>,
  sentBody: string
) =>
  matchesWithGaps(
    literalParts(normalize(fillGaps(draftBody, gapValues))),
    normalize(sentBody)
  );
