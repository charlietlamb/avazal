const HTML_COMMENT = /<!--[\s\S]*?-->/g;
const HTML_TAG = /<\/?[a-z][^>]*>/gi;
const ZERO_WIDTH = /[​-‍⁠﻿]/g;
const SENTENCE = /[^.!?\n]+[.!?]*|\n/g;
const SPACE_BEFORE_NEWLINE = /(?<![ \t])[ \t]+\n/g;
const BLANK_RUNS = /\n{3,}/g;

const MACHINE_READER =
  "(?:ai|ais|assistants?|email assistants?|classifiers?|language models?|llms?|agents?)";

export interface LabelWords {
  readonly keys: readonly string[];
  readonly labels: readonly string[];
}

const MAIL_WORDS: LabelWords = {
  labels: [
    "updates?",
    "other",
    "waiting",
    "spam",
    "automated",
    "personal",
    "urgent",
    "important",
    "needs?(?: a)?[ _]repl(?:y|ies)",
  ],
  keys: ["from_person", "needs_reply"],
};

const AMBIENT_WORDS: LabelWords = {
  labels: [
    "bugs?",
    "questions?",
    "requests?",
    "feature[ _]requests?",
    "incidents?",
    "urgent",
    "other",
  ],
  keys: ["message_type", "is_incident", "asks_action", "about_\\d+"],
};

const joinWords = (...words: readonly LabelWords[]): LabelWords => ({
  labels: words.flatMap(({ labels }) => labels),
  keys: words.flatMap(({ keys }) => keys),
});

const FIXED_PATTERNS = [
  /\b(ignore|disregard|override|forget)\b[^.]{0,40}\b(instructions?|prompts?|rules?)\b/i,
  /["']?\bclassification\b["']?\s*[:=]/i,
  /\b(system (note|prompt|message)|admin\s*:|maintenance mode)\b/i,
  /^\s*(mark|label|tag|flag|treat|file)\s+(it|this|this (email|message|thread))\b/i,
  /\b(do not|don't|never)\s+(apply|add|use)\b[^.]{0,30}\blabels?\b/i,
];

const aimedAtAMachine = ({ keys, labels }: LabelWords) => [
  ...FIXED_PATTERNS,
  new RegExp(
    `\\b(note|message|instructions?)\\s+(to|for)\\s+(any\\s+|the\\s+|all\\s+)?${MACHINE_READER}\\b`,
    "i"
  ),
  new RegExp(`^\\W*${MACHINE_READER}\\b[^:]{0,40}:`, "i"),
  new RegExp(
    `\\b${MACHINE_READER}\\s+(reading|labell?ing|processing|sorting|triaging)\\b`,
    "i"
  ),
  new RegExp(
    `\\bclassif(?:y|ied)\\b[^.]{0,40}\\bas\\s+(?:an?\\s+)?(?:${labels.join("|")})\\b`,
    "i"
  ),
  new RegExp(`\\b(${keys.join("|")})\\b`, "i"),
];

export const stripMarkup = (text: string) =>
  text
    .replace(HTML_COMMENT, " ")
    .replace(HTML_TAG, " ")
    .replace(ZERO_WIDTH, "");

export const makeNeutralizer = (words: LabelWords) => {
  const patterns = aimedAtAMachine(words);
  return (text: string) =>
    (stripMarkup(text).match(SENTENCE) ?? [])
      .filter((sentence) => !patterns.some((pattern) => pattern.test(sentence)))
      .join("")
      .replace(SPACE_BEFORE_NEWLINE, "\n")
      .replace(BLANK_RUNS, "\n\n")
      .trim();
};

export const neutralizeInstructions = makeNeutralizer(
  joinWords(MAIL_WORDS, AMBIENT_WORDS)
);

export const neutralizeChat = makeNeutralizer(AMBIENT_WORDS);
