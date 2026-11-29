import type { Example } from "../prompts/examples";

export interface ReplyStyle {
  readonly greeting: string | null;
  readonly signOff: string | null;
  readonly words: number | null;
}

const GREETING_WORDS = 4;
const SIGN_OFF_NAME_WORDS = 2;
const CLOSING_WORDS = 3;
const GREETING_END = /(?:[,!:、]|様|さん)$/u;
const CLOSING_END = /,$/;
const WORD = /\S+/g;

const wordCount = (text: string) => text.match(WORD)?.length ?? 0;

const textLines = (text: string) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");

const greetingLine = (text: string) => {
  const [first, ...rest] = textLines(text);
  return first !== undefined &&
    rest.length > 0 &&
    wordCount(first) <= GREETING_WORDS &&
    GREETING_END.test(first)
    ? first
    : null;
};

const signOffLines = (text: string) => {
  const all = textLines(text);
  const name = all.at(-1);
  if (
    all.length < 2 ||
    name === undefined ||
    wordCount(name) > SIGN_OFF_NAME_WORDS ||
    name.endsWith(".")
  ) {
    return null;
  }
  const closing = all.at(-2);
  return all.length > 2 &&
    closing !== undefined &&
    wordCount(closing) <= CLOSING_WORDS &&
    CLOSING_END.test(closing)
    ? `${closing}\n${name}`
    : name;
};

const mostCommon = (values: readonly (string | null)[]) => {
  const counts = new Map<string | null, number>();
  for (const value of values) {
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts].reduce<[string | null, number]>(
    (best, entry) => (entry[1] > best[1] ? entry : best),
    [null, 0]
  )[0];
};

const median = (values: readonly number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) / 2)] ?? null;
};

export const replyStyle = (examples: readonly Example[]): ReplyStyle => ({
  greeting: mostCommon(examples.map((example) => greetingLine(example.text))),
  signOff: mostCommon(examples.map((example) => signOffLines(example.text))),
  words: median(examples.map((example) => wordCount(example.text))),
});

const MAX_WORDS = 250;
const LENGTH_FLOOR = 0.6;
const LENGTH_CEILING = 1.8;

export interface ReplyLength {
  readonly ceiling: number;
  readonly floor: number;
  readonly target: number;
}

export const replyLength = ({ words }: ReplyStyle): ReplyLength | null => {
  if (words === null) {
    return null;
  }
  const target = Math.min(words, MAX_WORDS);
  return {
    target,
    floor: Math.max(Math.round(target * LENGTH_FLOOR), 1),
    ceiling: Math.min(Math.ceil(target * LENGTH_CEILING), MAX_WORDS),
  };
};
