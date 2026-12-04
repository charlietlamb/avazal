import { clopperLower } from "./tally";

export interface Point {
  readonly ok: boolean;
  readonly p: number;
}

export interface KeyPoint {
  readonly feature: number;
  readonly judge: number | undefined;
  readonly ok: boolean;
  readonly unembedded: boolean;
}

export interface Bars {
  readonly judge: number;
  readonly retrieval: number;
}

const MIN_N = 200;
const BOUND = 0.97;
const DEV_MIN = 20;
const DEV_PRECISION = 0.985;
const FAMILY = 4;

const steps = (from: number, to: number, step: number) =>
  Array.from(
    { length: Math.round((to - from) / step) + 1 },
    (_, i) => Math.round((from + i * step) * 100) / 100
  );

const SCORE_BARS = steps(0.5, 0.99, 0.01);
const RETRIEVAL_BARS = steps(0.2, 0.9, 0.1);
const JUDGE_BARS = steps(0.5, 0.95, 0.05);

const tallyOf = (kept: readonly { readonly ok: boolean }[]) => {
  const correct = kept.filter((point) => point.ok).length;
  const lower = clopperLower(correct, kept.length);
  return {
    n: kept.length,
    correct,
    lower,
    familyLower: clopperLower(correct, kept.length, 0.05 / FAMILY),
    passes: kept.length >= MIN_N && lower >= BOUND,
  };
};

const bothKeys = (bars: Bars) => (point: KeyPoint) =>
  point.judge !== undefined &&
  !point.unembedded &&
  point.feature >= bars.retrieval &&
  point.judge >= bars.judge;

const scoreCurve = (points: readonly Point[]) =>
  SCORE_BARS.map((bar) => ({
    bar,
    ...tallyOf(points.filter((point) => point.p >= bar)),
  }));

const twoKeyCurve = (points: readonly KeyPoint[]) =>
  RETRIEVAL_BARS.flatMap((retrieval) =>
    JUDGE_BARS.map((judge) => ({
      bars: { retrieval, judge },
      ...tallyOf(points.filter(bothKeys({ retrieval, judge }))),
    }))
  );

const devPick = <T extends { readonly correct: number; readonly n: number }>(
  curve: readonly T[]
) =>
  curve
    .filter(
      (point) => point.n >= DEV_MIN && point.correct / point.n >= DEV_PRECISION
    )
    .reduce<T | undefined>(
      (best, point) => (best && best.n >= point.n ? best : point),
      undefined
    );

export const scoreBar = (dev: readonly Point[]) =>
  devPick(scoreCurve(dev))?.bar;

export const boundBar = (points: readonly Point[]) =>
  scoreCurve(points).find(({ lower }) => lower >= BOUND) ?? null;

export const twoKeyBars = (dev: readonly KeyPoint[]) =>
  devPick(twoKeyCurve(dev))?.bars;

export const scoreVerdict = (
  bar: number | undefined,
  held: readonly Point[]
) =>
  bar === undefined
    ? null
    : { bar, ...tallyOf(held.filter((point) => point.p >= bar)) };

export const twoKeyVerdict = (
  bars: Bars | undefined,
  held: readonly KeyPoint[]
) => (bars ? { bars, ...tallyOf(held.filter(bothKeys(bars))) } : null);
