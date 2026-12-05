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
  readonly failedCalls: number;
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

export const WORK_GOLD =
  "work gold = distinct work items of the focal's exact gold edges; fixture memberships without an exact edge are not counted";

export const ALTERNATES =
  "acceptable alternates v2 = neutral, neither a pick nor a miss: at exact level by target and relation, at work level by target alone; v1 left work picks of an alternate target scored";

export const sliceLabels = (
  familyOf: (focal: LinkInput) => string,
  focal: LinkInput
) => {
  const id = identifierBearing(focal) ? "id-bearing" : "id-free";
  return ["all", id, `${familyOf(focal)}|${id}`];
};

export const scoreRow = (
  world: World,
  { focal, decisions }: ArenaRow
): Record<Level, LevelJudged> => {
  const { itemsOf, neutral, workOnly } = world.truth;
  const gold = world.truth.links.filter(
    ({ fromSubject }) => fromSubject === focal.subject
  );
  const goldItems = new Set([
    ...gold.map(({ workItem }) => workItem),
    ...(workOnly?.(focal.subject) ?? []).flatMap((to) => [...itemsOf(to)]),
  ]);
  const goldEdges = new Set(gold.map(({ to, rel }) => `${to}\n${rel}`));
  const edgeOf = ({ target, relation }: LinkDecision) =>
    `${target}\n${relation}`;
  const itemOf = ({ target }: LinkDecision) =>
    [...itemsOf(target)].find((item) => goldItems.has(item)) ??
    [...itemsOf(target)][0] ??
    target;
  const accepted = (pick: LinkDecision) =>
    neutral?.(
      focal.subject,
      pick.target,
      pick.level === "exact" ? pick.relation : undefined
    ) === true;
  const judge = (
    picks: readonly LinkDecision[],
    keyOf: (pick: LinkDecision) => string,
    golden: ReadonlySet<string>
  ): LevelJudged => {
    const keys = byKey(
      picks.filter((pick) => golden.has(keyOf(pick)) || !accepted(pick)),
      keyOf
    );
    return {
      n: golden.size,
      hit: keys.filter(({ key }) => golden.has(key)).length,
      points: keys.map(({ key, p }) => ({ p, ok: golden.has(key) })),
    };
  };
  const exact = live(decisions, "exact");
  return {
    exact: judge(exact, edgeOf, goldEdges),
    work: judge(live(decisions, "work"), itemOf, goldItems),
    workFromExact: judge(exact, itemOf, goldItems),
  };
};

const levelReport = (
  judged: readonly Record<Level, LevelJudged>[],
  level: Level,
  failed: number
) => {
  const rows = judged.map((row) => row[level]);
  const points = rows.flatMap((row) => row.points);
  const gold = rows.reduce((sum, row) => sum + row.n, 0);
  const controls = rows.filter((row) => row.n === 0);
  const bar = boundBar(points);
  return {
    failed,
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
  const slices = Map.groupBy(
    rows.flatMap((row) =>
      sliceLabels(familyOf, row.focal).map((slice) => [slice, row] as const)
    ),
    ([slice]) => slice
  );
  const calls = rows.flatMap((row) => row.calls);
  const costUsd = calls.reduce((sum, call) => sum + call.costUsd, 0);
  return {
    workGold: WORK_GOLD,
    alternates: ALTERNATES,
    focals: rows.length,
    scored: scored.length,
    failed: rows.length - scored.length,
    failedCalls: rows.reduce((sum, row) => sum + row.failedCalls, 0),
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
        .map(([slice, entries]) => {
          const healthy = entries
            .map(([, row]) => row)
            .filter(({ failure }) => failure === undefined);
          const judged = healthy.map((row) => scoreRow(world, row));
          const failed = entries.length - healthy.length;
          return [
            slice,
            {
              focals: entries.length,
              failed,
              ...(Object.fromEntries(
                LEVELS.map((level) => [
                  level,
                  levelReport(judged, level, failed),
                ])
              ) as Record<Level, ReturnType<typeof levelReport>>),
            },
          ];
        })
    ),
  };
};
