import type { JudgeDecision } from "../../../src/links/judge";
import type { LinkInput } from "../../../src/links/link-input";
import { calibration } from "../calibration";
import type { World } from "../corpus";
import { percentile } from "../cost";
import { boundBar, type Point } from "../gates";
import { identifierBearing } from "../paired-context";
import { ratio } from "../tally";
import type { LinkDecision } from "./contract";

export interface ArenaRow {
  readonly calls: readonly JudgeDecision[];
  readonly decisions: readonly LinkDecision[];
  readonly failure?: string;
  readonly focal: LinkInput;
  readonly ms: number;
}

const LEVELS = ["work", "exact"] as const;
type Level = (typeof LEVELS)[number];

interface Judged {
  readonly abstained: boolean;
  readonly gold: Record<Level, { readonly hit: number; readonly n: number }>;
  readonly points: Record<Level, readonly Point[]>;
  readonly slices: readonly string[];
}

const strongest = (decisions: readonly LinkDecision[]) =>
  [
    ...Map.groupBy(
      decisions.filter(({ abstain }) => !abstain),
      ({ level, target, relation }) => `${level}\n${target}\n${relation}`
    ).values(),
  ].flatMap((same) =>
    same.sort((a, b) => b.confidence - a.confidence).slice(0, 1)
  );

const judge = (
  world: World,
  familyOf: (focal: LinkInput) => string,
  { focal, decisions }: ArenaRow
): Judged => {
  const { itemsOf } = world.truth;
  const gold = world.truth.links.filter(
    ({ fromSubject }) => fromSubject === focal.subject
  );
  const goldItems = new Set(gold.map(({ workItem }) => workItem));
  const picks = strongest(decisions);
  const exact = picks.filter(({ level }) => level === "exact");
  const exactOk = (pick: LinkDecision) =>
    gold.some(({ to, rel }) => to === pick.target && rel === pick.relation);
  const sameWork = (target: string) =>
    [...itemsOf(target)].some((item) => goldItems.has(item));
  const workTargets = [...new Set(picks.map(({ target }) => target))];
  const id = identifierBearing(focal) ? "id-bearing" : "id-free";
  return {
    abstained: picks.length === 0,
    slices: ["all", id, `${familyOf(focal)}|${id}`],
    points: {
      exact: exact.map((pick) => ({ p: pick.confidence, ok: exactOk(pick) })),
      work: workTargets.map((target) => ({
        p: Math.max(
          ...picks
            .filter((pick) => pick.target === target)
            .map(({ confidence }) => confidence)
        ),
        ok: sameWork(target),
      })),
    },
    gold: {
      exact: {
        n: gold.length,
        hit: gold.filter(({ to, rel }) =>
          exact.some((pick) => pick.target === to && pick.relation === rel)
        ).length,
      },
      work: {
        n: goldItems.size,
        hit: [...goldItems].filter((item) =>
          workTargets.some((target) => itemsOf(target).has(item))
        ).length,
      },
    },
  };
};

const levelReport = (judged: readonly Judged[], level: Level) => {
  const points = judged.flatMap((row) => row.points[level]);
  const gold = judged.reduce((sum, row) => sum + row.gold[level].n, 0);
  const hit = judged.reduce((sum, row) => sum + row.gold[level].hit, 0);
  const bar = boundBar(points);
  return {
    picks: points.length,
    precision: ratio(points.filter(({ ok }) => ok).length, points.length),
    recall: ratio(hit, gold),
    gold,
    ece: calibration(points.map(({ p, ok }) => ({ p, label: ok }))).ece,
    boundBar: bar && { bar: bar.bar, n: bar.n, lower: bar.lower },
  };
};

const sliceReport = (judged: readonly Judged[]) => {
  const negatives = judged.filter(({ gold }) => gold.exact.n === 0);
  return {
    focals: judged.length,
    negativeControls: negatives.length,
    abstainAccuracy: ratio(
      negatives.filter(({ abstained }) => abstained).length,
      negatives.length
    ),
    ...Object.fromEntries(
      LEVELS.map((level) => [level, levelReport(judged, level)])
    ),
  };
};

export const scoreArena = (
  world: World,
  familyOf: (focal: LinkInput) => string,
  rows: readonly ArenaRow[]
) => {
  const judged = rows.map((row) => judge(world, familyOf, row));
  const slices = Map.groupBy(
    judged.flatMap((row) => row.slices.map((slice) => [slice, row] as const)),
    ([slice]) => slice
  );
  const calls = rows.flatMap((row) => row.calls);
  const costUsd = calls.reduce((sum, call) => sum + call.costUsd, 0);
  return {
    focals: rows.length,
    failed: rows.filter(({ failure }) => failure !== undefined).length,
    jevCalls: calls.length,
    cachedCalls: calls.filter(({ cached }) => cached).length,
    costUsd,
    costPer1kEvents: ratio(costUsd * 1000, rows.length),
    p95Ms: percentile(
      rows.map(({ ms }) => ms),
      0.95
    ),
    slices: Object.fromEntries(
      [...slices]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([slice, entries]) => [
          slice,
          sliceReport(entries.map(([, row]) => row)),
        ])
    ),
  };
};
