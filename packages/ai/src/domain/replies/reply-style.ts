import { GAP_TOKEN } from "@avazal/schema/mail/ai";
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

const segments = new Intl.Segmenter(undefined, { granularity: "word" });

export const countWords = (text: string) =>
  [...segments.segment(text.replace(GAP_TOKEN, "gap"))].filter(
    (segment) => segment.isWordLike
  ).length;

const mean = (values: readonly number[]) =>
  values.length === 0
    ? null
    : values.reduce((sum, value) => sum + value, 0) / values.length;

export const replyStyle = (examples: readonly Example[]): ReplyStyle => ({
  greeting: mostCommon(examples.map((example) => greetingLine(example.text))),
  signOff: mostCommon(examples.map((example) => signOffLines(example.text))),
  words: mean(examples.map((example) => countWords(example.text))),
});

const MAX_WORDS = 250;
const LENGTH_FLOOR = 0.5;
const LENGTH_CEILING = 2;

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
    target: Math.round(target),
    floor: Math.max(Math.ceil(target * LENGTH_FLOOR), 1),
    ceiling: Math.min(Math.floor(target * LENGTH_CEILING), MAX_WORDS),
  };
};

export const withinLength = (text: string, length: ReplyLength | null) => {
  const words = countWords(text);
  return length === null || (words >= length.floor && words <= length.ceiling);
};
