import { GAP_TOKEN } from "@avazal/schema/mail/ai";

const HONORIFIC_SALUTATION = /^\S+(?:様|さん)[,、]?$/u;
const words = new Intl.Segmenter(undefined, { granularity: "word" });
const LEADING_WORD = /^[\p{L}']+/u;
const CLOSING_PUNCTUATION = /[.,!]+$/;
const TIME_OF_DAY_GREETING = /^good (?:morning|afternoon|evening|day)\b/i;

const MIN_LENGTH_RATIO = 0.5;
const MAX_LENGTH_RATIO = 2;

type Greeting = "hi" | "hello" | "dear" | "good" | "name" | "none";
type SignOff = "name" | "initial" | "none";

const GREETING_WORDS: Readonly<Record<string, Greeting>> = {
  hi: "hi",
  hey: "hi",
  hiya: "hi",
  hola: "hi",
  bonjour: "hi",
  salut: "hi",
  hallo: "hi",
  ciao: "hi",
  hello: "hello",
  dear: "dear",
  estimado: "dear",
  estimada: "dear",
  querido: "dear",
  querida: "dear",
  cher: "dear",
  chère: "dear",
  buenos: "good",
  buenas: "good",
};

const wordCount = (text: string) =>
  [...words.segment(text.replace(GAP_TOKEN, "gap"))].filter(
    (segment) => segment.isWordLike
  ).length;

const nonEmptyLines = (text: string) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");

const firstNameOf = (name: string) => (name.split(" ")[0] ?? "").toLowerCase();

const greetingOf = (text: string, recipientName: string): Greeting => {
  const first = nonEmptyLines(text)[0] ?? "";
  const word = first.match(LEADING_WORD)?.[0]?.toLowerCase() ?? "";
  if (HONORIFIC_SALUTATION.test(first)) {
    return "hi";
  }
  if (TIME_OF_DAY_GREETING.test(first)) {
    return "good";
  }
  const greeting = GREETING_WORDS[word];
  if (greeting !== undefined) {
    return greeting;
  }
  return word !== "" && word === firstNameOf(recipientName) ? "name" : "none";
};

const signOffOf = (text: string, ownerName: string): SignOff => {
  const last = (nonEmptyLines(text).at(-1) ?? "")
    .replace(CLOSING_PUNCTUATION, "")
    .toLowerCase();
  const firstName = firstNameOf(ownerName);
  if (last === firstName || last === ownerName.toLowerCase()) {
    return "name";
  }
  return last === firstName.slice(0, 1) ? "initial" : "none";
};

export interface StyleCheck {
  readonly draftGreeting: Greeting;
  readonly draftSignOff: SignOff;
  readonly exampleGreetings: readonly Greeting[];
  readonly exampleSignOffs: readonly SignOff[];
  readonly lengthRatio: number;
  readonly lengthWithinBounds: boolean;
  readonly styleConsistent: boolean;
}

export interface StyledText {
  readonly body: string;
  readonly recipient: string;
}

export const checkStyle = (
  draft: StyledText,
  examples: readonly StyledText[],
  ownerName: string
): StyleCheck => {
  const meanExampleWords =
    examples.reduce((sum, example) => sum + wordCount(example.body), 0) /
    Math.max(examples.length, 1);
  const lengthRatio =
    meanExampleWords === 0 ? 1 : wordCount(draft.body) / meanExampleWords;
  const exampleGreetings = examples.map((example) =>
    greetingOf(example.body, example.recipient)
  );
  const exampleSignOffs = examples.map((example) =>
    signOffOf(example.body, ownerName)
  );
  const draftGreeting = greetingOf(draft.body, draft.recipient);
  const draftSignOff = signOffOf(draft.body, ownerName);
  return {
    lengthRatio,
    lengthWithinBounds:
      lengthRatio >= MIN_LENGTH_RATIO && lengthRatio <= MAX_LENGTH_RATIO,
    draftGreeting,
    draftSignOff,
    exampleGreetings,
    exampleSignOffs,
    styleConsistent:
      examples.length === 0 ||
      (exampleGreetings.includes(draftGreeting) &&
        exampleSignOffs.includes(draftSignOff)),
  };
};
