import type { ArenaRow } from "../arena/score";
import { scoreArena } from "../arena/score";
import type { Arena } from "../arena/tiers";
import { percentile } from "../cost";
import { identifierBearing } from "../paired-context";
import { arms, type Comparison } from "./comparison";
import { costSummary, extraCost } from "./cost-summary";

type Row = Comparison[number][number];

export const summarize = ({ world, familyOf }: Arena, rows: readonly Row[]) => {
  const score = scoreArena(world, familyOf, rows);
  const workOnly = scoreArena(
    world,
    familyOf,
    rows.map(
      (row): ArenaRow => ({
        ...row,
        decisions: row.decisions.filter(({ level }) => level === "work"),
      })
    )
  );
  const abstentions = rows.filter(
    ({ decisions, failure }) => !failure && decisions.length === 0
  );
  const abstainedWithId = abstentions.filter(({ focal }) =>
    identifierBearing(focal)
  ).length;
  return {
    ...score,
    slices: Object.fromEntries(
      Object.entries(score.slices).map(([key, slice]) => [
        key,
        { ...slice, workOnly: workOnly.slices[key] },
      ])
    ),
    lookupCount: rows.reduce((total, row) => total + row.readKeys.length, 0),
    abstained: abstentions.length,
    abstainedWithId,
    abstainedWithoutId: abstentions.length - abstainedWithId,
    providerP95Ms: percentile(
      rows.map(({ calls }) => calls.reduce((ms, call) => ms + call.ms, 0)),
      0.95
    ),
  };
};

const stageOf = ({ routed, readKeys }: Row) => {
  if (!routed) {
    return "bypass";
  }
  return readKeys.length ? "read-and-rescore" : "route-without-read";
};

const cascadeStages = (arena: Arena, paired: Comparison) =>
  [
    ...Map.groupBy(
      paired.flatMap(([initial, , final]) =>
        initial && final ? [{ initial, final }] : []
      ),
      ({ final }) => stageOf(final)
    ),
  ].map(([stage, entries]) => ({
    stage,
    initial: summarize(
      arena,
      entries.map(({ initial }) => initial)
    ),
    final: summarize(
      arena,
      entries.map(({ final }) => final)
    ),
  }));

export const comparisonReport = (arena: Arena, paired: Comparison) =>
  arms.map((arm, index) => {
    const pairs = paired.flatMap((entry) => {
      const initial = entry[0];
      const compared = entry[index];
      return initial && compared ? [{ initial, compared }] : [];
    });
    return {
      arm,
      ...summarize(
        arena,
        pairs.map(({ compared }) => compared)
      ),
      extra: costSummary(
        pairs.map(({ initial, compared }) => extraCost(initial, compared))
      ),
      ...(arm === "cascade" && { stages: cascadeStages(arena, paired) }),
    };
  });
