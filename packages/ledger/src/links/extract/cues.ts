import type { LinkModel } from "../model/link-model";
import { escapeRegex, memoOn } from "../model/memo";

const LOOKBACK_WORDS = 4;
const sentenceBreak = /[.!?\n]/u;
const whitespace = /\s+/u;

const phraseOf = (words: readonly string[]) =>
  new RegExp(`\\b(?:${words.map(escapeRegex).join("|")})\\b`, "iu");

const orderedCues = memoOn((model: LinkModel) => {
  const ruled = new Set(
    model.rules.flatMap((rule) => (rule.cue === undefined ? [] : [rule.cue]))
  );
  return model.cues
    .filter((cue) => cue.words.length > 0)
    .toSorted(
      (left, right) =>
        Number(ruled.has(right.name)) - Number(ruled.has(left.name))
    )
    .map((cue) => [cue.name, phraseOf(cue.words)] as const);
});

const leadIn = (value: string, start: number) =>
  (value.slice(0, start).split(sentenceBreak).at(-1) ?? "")
    .trim()
    .split(whitespace)
    .slice(-LOOKBACK_WORDS)
    .join(" ");

export const cueOf = (model: LinkModel, value: string, start: number) => {
  const words = leadIn(value, start);
  return orderedCues(model).find(([, phrase]) => phrase.test(words))?.[0];
};
