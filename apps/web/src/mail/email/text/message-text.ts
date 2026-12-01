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

const lineAt = (lines: readonly string[], index: number) =>
  (lines[index] ?? "").trim();

const onlyQuotedFrom = (lines: readonly string[], index: number) =>
  lines
    .slice(index)
    .every((line) => line.trim() === "" || QUOTED.test(line.trim()));

const nextFilled = (lines: readonly string[], index: number) =>
  lines
    .slice(index)
    .find((line) => line.trim() !== "")
    ?.trim() ?? "";

const isQuoteStart = (lines: readonly string[], index: number) => {
  const line = lineAt(lines, index);
  const next = lineAt(lines, index + 1);
  if (QUOTED.test(line)) {
    return onlyQuotedFrom(lines, index);
  }
  if (ATTRIBUTION.test(line)) {
    return onlyQuotedFrom(lines, index + 1);
  }
  if (ATTRIBUTION_START.test(line) && ATTRIBUTION_END.test(next)) {
    return onlyQuotedFrom(lines, index + 2);
  }
  if (OUTLOOK_RULE.test(line)) {
    return OUTLOOK_FROM.test(nextFilled(lines, index + 1));
  }
  return (
    ORIGINAL_MESSAGE.test(line) ||
    (OUTLOOK_FROM.test(line) && OUTLOOK_FIELD.test(next))
  );
};

const orNull = (text: string) => (text === "" ? null : text);

const QUOTE_MARKER = /^\s*>[ \t]?/;

const attributionLines = (lines: readonly string[]) => {
  if (ATTRIBUTION.test(lineAt(lines, 0))) {
    return 1;
  }
  return ATTRIBUTION_START.test(lineAt(lines, 0)) &&
    ATTRIBUTION_END.test(lineAt(lines, 1))
    ? 2
    : 0;
};

export const quotedBody = (quoted: string) => {
  const lines = quoted.split("\n");
  return trimEdges(
    lines
      .slice(attributionLines(lines))
      .map((line) => line.replace(QUOTE_MARKER, ""))
      .join("\n")
  );
};

export const splitMessageText = (text: string): MessageText => {
  const lines = trimEdges(text.replace(LINE_ENDINGS, "\n")).split("\n");
  const forwardAt = lines.findIndex((line) => FORWARDED.test(line.trim()));
  const searched = forwardAt === -1 ? lines : lines.slice(0, forwardAt);
  const quoteAt = searched.findIndex((_, index) => isQuoteStart(lines, index));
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
