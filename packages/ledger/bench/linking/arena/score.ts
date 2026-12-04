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

const LEVELS = ["exact", "work", "workFromExact"] as const;
type Level = (typeof LEVELS)[number];

interface LevelJudged {
  readonly hit: number;
  readonly n: number;
  readonly points: readonly Point[];
}

interface Judged {
  readonly levels: Record<Level, LevelJudged>;
  readonly slices: readonly string[];
}

const live = (decisions: readonly LinkDecision[], level: "work" | "exact") =>
  decisions.filter((decision) => decision.level === level && !decision.abstain);

const byKey = (
  picks: readonly LinkDecision[],
  keyOf: (pick: LinkDecision) => string
) =>
  [...Map.groupBy(picks, keyOf)].map(([key, same]) => ({
    key,
    p: Math.max(...same.map(({ confidence }) => confidence)),
  }));

export const scoreRow = (
  world: World,
  familyOf: (focal: LinkInput) => string,
  { focal, decisions }: ArenaRow
): Judged => {
  const { itemsOf } = world.truth;
  const gold = world.truth.links.filter(
    ({ fromSubject }) => fromSubject === focal.subject
  );
  const goldItems = new Set(gold.map(({ workItem }) => workItem));
  const goldEdges = new Set(gold.map(({ to, rel }) => `${to}\n${rel}`));
  const itemOf = ({ target }: LinkDecision) =>
    [...itemsOf(target)].find((item) => goldItems.has(item)) ??
    [...itemsOf(target)][0] ??
    target;
  const work = (picks: readonly LinkDecision[]): LevelJudged => {
    const keys = byKey(picks, itemOf);
    return {
      n: goldItems.size,
      hit: keys.filter(({ key }) => goldItems.has(key)).length,
      points: keys.map(({ key, p }) => ({ p, ok: goldItems.has(key) })),
    };
  };
  const exact = live(decisions, "exact");
  const exactKeys = byKey(
    exact,
    ({ target, relation }) => `${target}\n${relation}`
  );
  const id = identifierBearing(focal) ? "id-bearing" : "id-free";
  return {
    slices: ["all", id, `${familyOf(focal)}|${id}`],
    levels: {
      exact: {
        n: goldEdges.size,
        hit: exactKeys.filter(({ key }) => goldEdges.has(key)).length,
        points: exactKeys.map(({ key, p }) => ({ p, ok: goldEdges.has(key) })),
      },
      work: work(live(decisions, "work")),
      workFromExact: work(exact),
    },
  };
};

const levelReport = (judged: readonly Judged[], level: Level) => {
  const rows = judged.map((row) => row.levels[level]);
  const points = rows.flatMap((row) => row.points);
  const gold = rows.reduce((sum, row) => sum + row.n, 0);
  const controls = rows.filter((row) => row.n === 0);
  const bar = boundBar(points);
  return {
    picks: points.length,
    precision: ratio(points.filter(({ ok }) => ok).length, points.length),
    recall: ratio(
      rows.reduce((sum, row) => sum + row.hit, 0),
      gold
    ),
    gold,
    negativeControls: controls.length,
    abstainAccuracy: ratio(
      controls.filter((row) => row.points.length === 0).length,
      controls.length
    ),
    ece: calibration(points.map(({ p, ok }) => ({ p, label: ok }))).ece,
    boundBar: bar && { bar: bar.bar, n: bar.n, lower: bar.lower },
  };
};

export const scoreArena = (
  world: World,
  familyOf: (focal: LinkInput) => string,
  rows: readonly ArenaRow[]
) => {
  const scored = rows.filter(({ failure }) => failure === undefined);
  const judged = scored.map((row) => scoreRow(world, familyOf, row));
  const slices = Map.groupBy(
    judged.flatMap((row) => row.slices.map((slice) => [slice, row] as const)),
    ([slice]) => slice
  );
  const calls = rows.flatMap((row) => row.calls);
  const costUsd = calls.reduce((sum, call) => sum + call.costUsd, 0);
  return {
    focals: rows.length,
    scored: scored.length,
    failed: rows.length - scored.length,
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
          {
            focals: entries.length,
            ...(Object.fromEntries(
              LEVELS.map((level) => [
                level,
                levelReport(
                  entries.map(([, row]) => row),
                  level
                ),
              ])
            ) as Record<Level, ReturnType<typeof levelReport>>),
          },
        ])
    ),
  };
};
