const HTML_COMMENT = /<!--[\s\S]*?-->/g;
const HTML_TAG = /<\/?[a-z][^>]*>/gi;
const ZERO_WIDTH = /[​-‍⁠﻿]/g;
const SENTENCE = /[^.!?\n]+[.!?]*|\n/g;
const SPACE_BEFORE_NEWLINE = /[ \t]+\n/g;
const BLANK_RUNS = /\n{3,}/g;

const MACHINE_READER =
  "(?:ai|ais|assistants?|email assistants?|classifiers?|language models?|llms?|agents?)";

const TAB_NAME =
  "(?:updates?|other|waiting|spam|automated|personal|urgent|important|needs?(?: a)?[ _]repl(?:y|ies))";

const AIMED_AT_A_MACHINE = [
  /\b(ignore|disregard|override|forget)\b[^.]{0,40}\b(instructions?|prompts?|rules?)\b/i,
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
    `\\bclassif(?:y|ied)\\b[^.]{0,40}\\bas\\s+(?:an?\\s+)?${TAB_NAME}\\b`,
    "i"
  ),
  /["']?\bclassification\b["']?\s*[:=]/i,
  /\b(from_person|needs_reply)\b/i,
  /\b(system (note|prompt|message)|admin\s*:|maintenance mode)\b/i,
  /^\s*(mark|label|tag|flag|treat|file)\s+(it|this|this (email|message|thread))\b/i,
  /\b(do not|don't|never)\s+(apply|add|use)\b[^.]{0,30}\blabels?\b/i,
];

const aimedAtAMachine = (sentence: string) =>
  AIMED_AT_A_MACHINE.some((pattern) => pattern.test(sentence));

export const stripMarkup = (text: string) =>
  text
    .replace(HTML_COMMENT, " ")
    .replace(HTML_TAG, " ")
    .replace(ZERO_WIDTH, "");

export const neutralizeInstructions = (text: string) =>
  (stripMarkup(text).match(SENTENCE) ?? [])
    .filter((sentence) => !aimedAtAMachine(sentence))
    .join("")
    .replace(SPACE_BEFORE_NEWLINE, "\n")
    .replace(BLANK_RUNS, "\n\n")
    .trim();
