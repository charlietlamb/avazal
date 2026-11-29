import {
  COMBINING_TEXT,
  EMOJI_TEXT,
  ESCAPE_TEXT,
  MRKDWN_TEXT,
  RTL_TEXT,
  SLACK_CONTROL_TEXT,
} from "@avazal/testing/property/strings";
import type { Rng } from "./rng";

const WORDS = [
  "Harbor",
  "export",
  "pricing",
  "Northwind",
  "pilot",
  "rollout",
  "dashboard",
  "metrics",
  "the",
  "and",
  "review",
  "tomorrow",
] as const;

const UNICODE = [...RTL_TEXT, ...EMOJI_TEXT, ...COMBINING_TEXT] as const;

const MALFORMED = [
  ...MRKDWN_TEXT,
  ...SLACK_CONTROL_TEXT,
  ...ESCAPE_TEXT,
] as const;

const MENTIONS = [
  "@maya",
  "@daniel",
  "@priya",
  "@sarah",
  "@tom",
  "@here",
] as const;

const words = (rng: Rng, count: number) =>
  Array.from({ length: count }, () => rng.pick(WORDS)).join(" ");

const code = (rng: Rng) =>
  [
    "```",
    ...Array.from(
      { length: rng.int(40, 300) },
      (_, line) => `const value${line} = compute(${line}, "${words(rng, 2)}");`
    ),
    "```",
  ].join("\n");

export type ContentKind =
  | "short"
  | "long"
  | "unicode"
  | "code"
  | "mentions"
  | "malformed";

export const CONTENT_WEIGHTS: readonly (readonly [ContentKind, number])[] = [
  ["short", 5],
  ["long", 1],
  ["unicode", 2],
  ["code", 1],
  ["mentions", 1],
  ["malformed", 2],
];

export const contentOf = (rng: Rng, kind: ContentKind): string => {
  switch (kind) {
    case "short":
      return words(rng, rng.int(1, 12));
    case "long":
      return words(rng, rng.int(300, 550));
    case "unicode":
      return `${rng.pick(UNICODE)} ${rng.pick(UNICODE)}`;
    case "code":
      return code(rng);
    case "mentions":
      return `${Array.from({ length: rng.int(5, 25) }, () => rng.pick(MENTIONS)).join(" ")} thanks`;
    default:
      return `${rng.pick(MALFORMED)} ${rng.pick(MALFORMED)}`;
  }
};
