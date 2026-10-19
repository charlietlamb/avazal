export interface MessageText {
  readonly paragraphs: readonly string[];
  readonly quoted: string | null;
}

const LINE_BREAK = /\r?\n/;
const BLANK_LINES = /\n\s*\n/;
const QUOTE_START = [
  /^>/,
  /^On .+wrote:$/,
  /^-{2,}\s*Original Message\s*-{2,}$/i,
  /^From: .+$/,
];

const isQuoteStart = (line: string) =>
  QUOTE_START.some((pattern) => pattern.test(line.trim()));

const toParagraphs = (text: string) =>
  text
    .split(BLANK_LINES)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph.length > 0);

export const splitMessageText = (text: string): MessageText => {
  const lines = text.split(LINE_BREAK);
  const cut = lines.findIndex(isQuoteStart);
  if (cut <= 0) {
    return { paragraphs: toParagraphs(lines.join("\n")), quoted: null };
  }
  const quoted = lines.slice(cut).join("\n").trim();
  return {
    paragraphs: toParagraphs(lines.slice(0, cut).join("\n")),
    quoted: quoted || null,
  };
};

export const firstLine = (text: string) =>
  splitMessageText(text).paragraphs[0]?.split(LINE_BREAK)[0] ?? "";
