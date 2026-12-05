import type { CorpusSplit } from "../../../corpus";
import { parseTemplates, type Templates } from "../bank";
import { DAY } from "../clock";
import { devLexicon } from "./dev-lexicon";
import { devVoice } from "./dev-voice";
import type { Lexicon } from "./lexicon";
import { testLexicon } from "./test-lexicon";
import { testVoice } from "./test-voice";

export const FAMILIES = [
  "thread-spread",
  "subject-pivot",
  "multi-day",
  "id-free",
  "release",
  "negative",
] as const;
export type Family = (typeof FAMILIES)[number];

export interface SplitConfig {
  readonly base: number;
  readonly counts: Record<Family, number>;
  readonly lexicon: Lexicon;
  readonly orgs: readonly string[];
  readonly split: CorpusSplit;
  readonly start: number;
  readonly voice: () => Templates;
}

export const SPANS: Record<Family, number> = {
  "thread-spread": 7 * DAY,
  "subject-pivot": 7 * DAY,
  "multi-day": 12 * DAY,
  "id-free": 6 * DAY,
  release: 9 * DAY,
  negative: 2 * DAY,
};

const COUNTS: Record<Family, number> = {
  "thread-spread": 14,
  "subject-pivot": 10,
  "multi-day": 9,
  "id-free": 13,
  release: 12,
  negative: 60,
};

export const configOf = (split: "dev" | "test"): SplitConfig =>
  split === "dev"
    ? {
        split,
        base: 600,
        counts: COUNTS,
        lexicon: devLexicon,
        orgs: [
          "alderbank-labs",
          "cinder-pier",
          "dovetail-hq",
          "eddyline-works",
          "foxglove-dev",
          "gannet-yard",
        ],
        start: Date.UTC(2026, 0, 5),
        voice: () => parseTemplates(devVoice),
      }
    : {
        split,
        base: 700,
        counts: COUNTS,
        lexicon: testLexicon,
        orgs: [
          "harrow-gate",
          "ironwood-io",
          "juniper-bay",
          "kelpie-systems",
          "larkspur-co",
          "moorland-ai",
        ],
        start: Date.UTC(2026, 6, 6),
        voice: () => parseTemplates(testVoice),
      };
