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

const UNICODE = [
  "مرحبا بالعالم، هذا اختبار",
  "שלום עולם זה מבחן",
  "👨‍👩‍👧‍👦 👩🏽‍💻 🏳️‍🌈 🧑🏿‍🚀",
  "Z̷̢̛̤a̸͓͝l̵̰̈́g̶̱͒o̴̺͝",
  "日本語のテキストと中文字符",
  "é ä ​‍⁠ zero widths",
  "‮RTL override‬ back",
  "🇬🇧🇺🇸🇯🇵 flags ✅❌",
] as const;

const MALFORMED = [
  "*bold _ital ~strike `code",
  "```unclosed fence",
  "<http://example.com|",
  ">>> quote with *mixed _marks",
  "<!here> <!channel> <#C0NOPE|>",
  "&lt;tag&gt; &amp;amp; <b>html</b>",
  "~~double~~ __under__ **star**",
  "`a` ``b`` ```c```",
  "* list\n- dash\n1. one\n\n> quote",
  ":not_an_emoji: :+1::skin-tone-9:",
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
