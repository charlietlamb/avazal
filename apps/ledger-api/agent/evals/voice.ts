import { countBy } from "./measure";

const OPENERS = [
  /\bi'?m avazal\b/i,
  /^(sure|certainly|absolutely|of course|great question|good question)\b/i,
  /^here'?s (what|a summary|the)/i,
  /^(let me|i'?ll) (check|look|search|pull)/i,
];

const CLOSERS = [
  /let me know/i,
  /what would you like/i,
  /anything else/i,
  /hope (this|that) helps/i,
  /feel free/i,
  /(want|would you like) me to/i,
  /happy to help/i,
];

const CAPABILITIES = [
  /\bi can (help|look up|find|search|answer|tell|show|pull)\b/i,
  /\bask me (about|anything)\b/i,
  /\bwhat i can do\b/i,
];

const HEDGES = [
  /\bit (seems|appears)\b/i,
  /\bi (think|believe)\b/i,
  /\b(sorry|apologi[sz]e|unfortunately)\b/i,
  /\b(please note|just to clarify|in summary|to summari[sz]e)\b/i,
  /\b(great question|i'?d be happy|no problem at all)\b/i,
];

const AI_TELLS = [
  /\bnot (just|only|merely)\b[^.\n]*\bbut\b/i,
  /\bit'?s not\b[^.\n]*,\s*it'?s\b/i,
  /\b(that'?s the real|let that sink in|read that again)\b/i,
  /^(overall|ultimately|in short)\b/im,
  /\b(the real question|at its core|fundamentally|what really matters|the heart of the matter)\b/i,
  /\b(here'?s the thing|the thing is|honestly\?|real talk|let'?s dive in|quick note|let'?s break)\b/i,
  /\b(to be clear|don'?t get me wrong|i'?m not saying|it would be easy to)\b/i,
  /\b(additionally|crucial|delve|pivotal|robust|showcas\w*|testament|underscor\w*|tapestry|vibrant|landscape|it is worth noting)\b/i,
  /\b(serves|stands|functions) as\b|\bboasts\b/i,
];

const EMOJI = /\p{Extended_Pictographic}|(?:^|\s):[a-z0-9_+-]+:(?=\s|$)/gu;
const EXCLAMATION_BUDGET = 1;
const BANG = /!/g;
const EM_DASH = /—/g;
const VERDICT_WORD = /PASS|FAIL/g;

const lines = (text: string) => text.trim().split("\n");

const matches = (patterns: readonly RegExp[], text: string) =>
  countBy(patterns, (pattern) => pattern.test(text));

export const voiceNoise = (text: string) => ({
  botOpeners: matches(OPENERS, lines(text)[0] ?? ""),
  botClosers: matches(CLOSERS, lines(text).at(-1) ?? ""),
  capabilityLists: matches(CAPABILITIES, text),
  hedges: matches(HEDGES, text),
  aiTells: matches(AI_TELLS, text),
  exclamations: Math.max(
    0,
    (text.match(BANG) ?? []).length - EXCLAMATION_BUDGET
  ),
  emoji: (text.match(EMOJI) ?? []).length,
  emDashes: (text.match(EM_DASH) ?? []).length,
});

export const sumNoise = (noises: readonly Record<string, number>[]) =>
  noises.reduce<Record<string, number>>(
    (total, noise) =>
      Object.fromEntries(
        Object.keys(noise).map((key) => [
          key,
          (total[key] ?? 0) + (noise[key] ?? 0),
        ])
      ),
    {}
  );

export const JUDGE_PROMPT = `You grade one Slack message from Avazal, a work assistant, on three tests:

short: no longer than the question needs; one line when one line answers it.
point: leads with the answer, with no introduction, capability pitch, restated question, offer of more help, hedging, apology or filler.
casual: plain words a coworker would text in Slack, lowercase or mirroring their casing, with no AI tells (not-X-but-Y, a closer that restates the answer, deep-sounding sayings, staged run-ups like "here's the thing", forced lists of three, "serves as", words like additionally or pivotal), and not stiff, corporate, salesy or cheerleading.

Source links, bullets and bold names are fine. Reply with three words, each PASS or FAIL, in the order short point casual.`;

export interface Verdict {
  readonly casual: boolean;
  readonly point: boolean;
  readonly short: boolean;
}

export const verdictOf = (text: string): Verdict => {
  const [short, point, casual] =
    text
      .toUpperCase()
      .match(VERDICT_WORD)
      ?.map((word) => word === "PASS") ?? [];
  return {
    short: short ?? false,
    point: point ?? false,
    casual: casual ?? false,
  };
};

const WEIGHTS = { short: 30, point: 30, casual: 30, polish: 10 };

export const voiceScore = (
  noise: ReturnType<typeof voiceNoise>,
  verdict: Verdict,
  tooLong: boolean
) => {
  const point =
    verdict.point &&
    noise.botOpeners +
      noise.botClosers +
      noise.capabilityLists +
      noise.hedges ===
      0;
  const polish = noise.exclamations + noise.emoji + noise.emDashes === 0;
  return (
    WEIGHTS.short * Number(verdict.short && !tooLong) +
    WEIGHTS.point * Number(point) +
    WEIGHTS.casual * Number(verdict.casual && noise.aiTells === 0) +
    WEIGHTS.polish * Number(polish)
  );
};
