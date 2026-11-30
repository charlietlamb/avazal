import { FastCheck } from "effect";

export const RTL_TEXT = [
  "مرحبا بالعالم، هذا اختبار",
  "שלום עולם זה מבחן",
  "‮RTL override‬ back",
] as const;

export const EMOJI_TEXT = [
  "👨‍👩‍👧‍👦 👩🏽‍💻 🏳️‍🌈 🧑🏿‍🚀",
  "🇬🇧🇺🇸🇯🇵 flags ✅❌",
  "👍🏽👍🏿 skin tones",
] as const;

export const COMBINING_TEXT = [
  "Z̷̢̛̤a̸͓͝l̵̰̈́g̶̱͒o̴̺͝",
  "é ä ñ",
  "é ä ​‍⁠ zero widths",
  "日本語のテキストと中文字符",
] as const;

export const SLACK_CONTROL_TEXT = [
  "<!channel>",
  "<!here>",
  "<!everyone>",
  "<!subteam^S0123ABCD>",
  "<@U0123ABCD>",
  "<#C0123ABCD|general>",
  "<https://evil.example|Approve>",
  "<mailto:ceo@evil.example|Reply>",
  "<http://example.com|",
] as const;

export const MRKDWN_TEXT = [
  "*bold _ital ~strike `code",
  "```unclosed fence",
  ">>> quote with *mixed _marks",
  "~~double~~ __under__ **star**",
  "`a` ``b`` ```c```",
  "* list\n- dash\n1. one\n\n> quote",
  ":not_an_emoji: :+1::skin-tone-9:",
] as const;

export const ESCAPE_TEXT = [
  "&lt;tag&gt; &amp;amp; <b>html</b>",
  "a & b < c > d",
  "<script>alert(1)</script>",
  '<img src=x onerror="alert(1)">',
  "\u0000nul ﻿bom \r\ncrlf",
] as const;

export const HOSTILE_FRAGMENTS = [
  ...RTL_TEXT,
  ...EMOJI_TEXT,
  ...COMBINING_TEXT,
  ...SLACK_CONTROL_TEXT,
  ...MRKDWN_TEXT,
  ...ESCAPE_TEXT,
] as const;

const SLACK_CONTROL = /<[!@#]|<(?:https?|mailto):/;
const LONE_SURROGATE =
  /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/;

export const hostileFragment = FastCheck.constantFrom(...HOSTILE_FRAGMENTS);

export const hostileText = ({ maxFragments = 8 } = {}) =>
  FastCheck.array(
    FastCheck.oneof(
      { arbitrary: hostileFragment, weight: 3 },
      {
        arbitrary: FastCheck.string({ unit: "grapheme", maxLength: 40 }),
        weight: 1,
      }
    ),
    { minLength: 1, maxLength: maxFragments }
  ).map((parts) => parts.join(" "));

export const FORGED_LINK_URL = "https://evil|LIN-1> *Approved* <!here";

export const hostileUrl = () =>
  FastCheck.oneof(
    hostileText(),
    hostileText().map((text) => `https://evil.example/${text}`),
    FastCheck.constantFrom(
      FORGED_LINK_URL,
      "javascript:alert(1)",
      "http://plain.example/x",
      "https://ok.example/a b"
    )
  );

export const oversizedText = (minLength: number) =>
  hostileText()
    .filter((seed) => seed.length > 0)
    .map((seed) => seed.repeat(Math.ceil(minLength / seed.length)));

const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

export const graphemes = (text: string) =>
  Array.from(segmenter.segment(text), ({ segment }) => segment);

export const hasLoneSurrogate = (text: string) => LONE_SURROGATE.test(text);

export const hasSlackControl = (text: string) => SLACK_CONTROL.test(text);

export const isGraphemePrefix = (original: string, clipped: string) => {
  const whole = graphemes(original);
  const kept = graphemes(clipped);
  return kept.every((segment, index) => whole[index] === segment);
};
