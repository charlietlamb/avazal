export interface MessageText {
  readonly body: string;
  readonly quoted: string | null;
  readonly signature: string | null;
}

const LINE_ENDINGS = /\r\n?/g;
const BLANK_EDGES = /^(?:[ \t]*\n)+|(?:\n[ \t]*)+$/g;
const SIGNATURE = /^--\s?$/;
const ATTRIBUTION = /^On\s.+wrote:$/;
const ATTRIBUTION_START = /^On\s.+[^:]$/;
const ATTRIBUTION_END = /wrote:$/;
const ORIGINAL_MESSAGE = /^-{2,}\s*Original Message\s*-{2,}$/i;
const OUTLOOK_RULE = /^_{10,}$/;
const OUTLOOK_FROM = /^From:\s.+/;
const OUTLOOK_FIELD = /^(Sent|Date|To|Subject):\s/;
const QUOTED = /^>/;
const FORWARDED = /^-{2,}\s*Forwarded message\s*-{2,}$/i;

const trimEdges = (text: string) => text.replace(BLANK_EDGES, "");

const isQuoteStart = (lines: readonly string[], index: number) => {
  const line = (lines[index] ?? "").trim();
  const next = (lines[index + 1] ?? "").trim();
  if (QUOTED.test(line) || ATTRIBUTION.test(line)) {
    return true;
  }
  if (ATTRIBUTION_START.test(line) && ATTRIBUTION_END.test(next)) {
    return true;
  }
  if (ORIGINAL_MESSAGE.test(line) || OUTLOOK_RULE.test(line)) {
    return true;
  }
  return OUTLOOK_FROM.test(line) && OUTLOOK_FIELD.test(next);
};

const isTrailingQuote = (lines: readonly string[], index: number) =>
  !QUOTED.test((lines[index] ?? "").trim()) ||
  lines
    .slice(index)
    .every((line) => line.trim() === "" || QUOTED.test(line.trim()));

const orNull = (text: string) => (text === "" ? null : text);

export const splitMessageText = (text: string): MessageText => {
  const lines = trimEdges(text.replace(LINE_ENDINGS, "\n")).split("\n");
  const forwardAt = lines.findIndex((line) => FORWARDED.test(line.trim()));
  const searched = forwardAt === -1 ? lines : lines.slice(0, forwardAt);
  const quoteAt = searched.findIndex(
    (_, index) => isQuoteStart(lines, index) && isTrailingQuote(lines, index)
  );
  const own = quoteAt <= 0 ? lines : lines.slice(0, quoteAt);
  const quoted = quoteAt <= 0 ? [] : lines.slice(quoteAt);
  const signatureAt = own.findIndex((line) => SIGNATURE.test(line));
  const body = signatureAt === -1 ? own : own.slice(0, signatureAt);
  const signature = signatureAt === -1 ? [] : own.slice(signatureAt + 1);
  return {
    body: trimEdges(body.join("\n")),
    signature: orNull(trimEdges(signature.join("\n"))),
    quoted: orNull(trimEdges(quoted.join("\n"))),
  };
};

export const firstLine = (text: string) =>
  splitMessageText(text)
    .body.split("\n")
    .find((line) => line.trim() !== "")
    ?.trim() ?? "";
