import type { LinkDecision } from "../../arena/contract";
import {
  goldOfWorld,
  healthyDecisions,
  MEASURES,
  type RunRow,
  scoreEvent,
} from "../../arena/event-score";
import type { Arena } from "../../arena/tiers";
import { percentile } from "../../cost";
import { clopperLower, ratio, wilson } from "../../tally";
import { GOLD_CLASSES, type GoldClass } from "./gold-class";
import { JOIN_STRATA, PROPOSED_WEIGHTS, STRATA, type Stratum } from "./spec";
import { DISPUTED } from "./tier";

type Measure = (typeof MEASURES)[number];

export interface ScoredRow extends RunRow {
  readonly costUsd: number;
  readonly ms: number;
}

const interval = (correct: number, n: number, floor: number) => ({
  n,
  correct,
  pct: ratio(correct, n),
  floor: ratio(floor, n),
  wilson95: wilson(correct, n),
  clopperPearson95:
    n === 0
      ? null
      : [
          clopperLower(correct, n, 0.025),
          1 - clopperLower(n - correct, n, 0.025),
        ],
  lowerOneSided95: clopperLower(correct, n),
});

const harmonic = (values: readonly number[]) =>
  values.some((value) => value === 0)
    ? 0
    : values.length / values.reduce((sum, value) => sum + 1 / value, 0);

const round = (value: number) => Math.round(value * 10_000) / 10_000;

export const scoreRun = (
  {
    world,
    focals,
    familyOf,
    classOf,
  }: Arena & {
    readonly classOf: (focal: { readonly subject: string }) => GoldClass;
  },
  rows: readonly ScoredRow[]
) => {
  const healthy = healthyDecisions(
    rows,
    focals.map(({ id }) => id)
  );
  const gold = goldOfWorld(world.inputs, world.truth.links);
  if (gold.moved.length > 0) {
    throw new Error(
      `v2 gold is not as-of: ${gold.moved.length} links point at later events`
    );
  }
  const verdicts = focals.map((focal) => {
    const own = gold.of(focal.subject);
    const judge = (decisions: readonly LinkDecision[] | undefined) =>
      scoreEvent(own, decisions, world.truth.itemsOf);
    return {
      family: familyOf(focal),
      goldClass: classOf(focal),
      gold: own.length > 0,
      run: judge(healthy.get(focal.id)),
      floor: judge([]),
    };
  });
  type Scope = typeof verdicts;
  const count = (scope: Scope, measure: Measure, key: "run" | "floor") =>
    scope.filter((verdict) => verdict[key][measure]).length;
  const cell = (scope: Scope, measure: Measure) =>
    interval(
      count(scope, measure, "run"),
      scope.length,
      count(scope, measure, "floor")
    );
  const scopeOf = (family: string) =>
    verdicts.filter((verdict) => verdict.family === family);
  const among = (strata: readonly Stratum[]) =>
    verdicts.filter(({ family }) =>
      (strata as readonly string[]).includes(family)
    );
  const judgement = STRATA.filter((stratum) => !JOIN_STRATA.has(stratum));
  const joins = STRATA.filter((stratum) => JOIN_STRATA.has(stratum));
  const balanced = (scope: Scope, measure: Measure, key: "run" | "floor") =>
    harmonic(
      [true, false].flatMap((withGold) => {
        const half = scope.filter(({ gold: has }) => has === withGold);
        return half.length === 0
          ? []
          : [count(half, measure, key) / half.length];
      })
    );
  const scored = judgement.filter((stratum) => scopeOf(stratum).length > 0);
  const totalWeight = scored.reduce((sum, s) => sum + PROPOSED_WEIGHTS[s], 0);
  const weighted = (measure: Measure, key: "run" | "floor") =>
    round(
      scored.reduce(
        (sum, stratum) =>
          sum +
          (PROPOSED_WEIGHTS[stratum] / totalWeight) *
            balanced(scopeOf(stratum), measure, key),
        0
      )
    );
  const byMeasure = <A>(make: (measure: Measure) => A) =>
    Object.fromEntries(
      MEASURES.map((measure) => [measure, make(measure)])
    ) as Record<Measure, A>;
  const ran = rows.filter(({ id }) => healthy.has(id));
  return {
    focals: focals.length,
    failedRows: focals.length - healthy.size,
    overall: byMeasure((measure) => cell(among(STRATA), measure)),
    judgement: {
      strata: judgement,
      weightedOver: scored,
      ...byMeasure((measure) => ({
        ...cell(among(judgement), measure),
        weightedBalanced: {
          pct: weighted(measure, "run"),
          floor: weighted(measure, "floor"),
        },
      })),
    },
    structuralJoins: {
      strata: joins,
      ...byMeasure((measure) => cell(among(joins), measure)),
    },
    goldClasses: Object.fromEntries(
      GOLD_CLASSES.map((goldClass) => {
        const scope = among(STRATA).filter(
          (verdict) => verdict.goldClass === goldClass
        );
        return [goldClass, byMeasure((measure) => cell(scope, measure))];
      })
    ),
    disputed: Object.fromEntries(
      STRATA.flatMap((stratum) => {
        const scope = scopeOf(`${DISPUTED}${stratum}`);
        return scope.length === 0
          ? []
          : [[stratum, byMeasure((measure) => cell(scope, measure))]];
      })
    ),
    strata: Object.fromEntries(
      STRATA.map((stratum) => {
        const scope = scopeOf(stratum);
        return [
          stratum,
          {
            withGold: scope.filter(({ gold: has }) => has).length,
            judgementDependent: scope.filter(
              ({ goldClass }) =>
                goldClass === "mixed" || goldClass === "judgement-only"
            ).length,
            ...byMeasure((measure) => cell(scope, measure)),
          },
        ];
      })
    ),
    costUsd: rows.reduce((sum, { costUsd }) => sum + costUsd, 0),
    msP50: percentile(
      ran.map(({ ms }) => ms),
      0.5
    ),
    msP95: percentile(
      ran.map(({ ms }) => ms),
      0.95
    ),
  };
};
