import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { subjectKind } from "../../../src/links/subject-kind";
import type { LinkDecision } from "../arena/contract";
import { ARENA_RESULTS } from "../arena/jev";
import { type ArenaRow, scoreArena } from "../arena/score";
import { arenaTier } from "../arena/tiers";
import { adjudicate } from "./adjudicate";

interface StoredRow {
  readonly decisions: readonly LinkDecision[];
  readonly failure?: string;
  readonly id: string;
}

interface Stored {
  readonly rows: readonly StoredRow[];
  readonly score: ReturnType<typeof scoreArena>;
}

type Decide = (row: StoredRow) => readonly LinkDecision[];

const DIR = join(ARENA_RESULTS, "stepback");
const SLICES = ["all", "id-bearing", "id-free"] as const;
const LEVELS = ["exact", "work"] as const;
const TARGETS = [0.95, 0.97, 0.99] as const;
const RUN = /^stepback\.(.+)-L1-dev-live-r(\d)-/u;

const arena = arenaTier("L1", "dev");
const focalById = new Map(arena.focals.map((focal) => [focal.id, focal]));
const adjudicated = adjudicate(arena.world);
const views = {
  raw: {
    world: arena.world,
    rewrite: (_: unknown, d: readonly LinkDecision[]) => [...d],
  },
  adjudicated,
} as const;

const rowsOf = (stored: Stored, decide: Decide) =>
  stored.rows.flatMap((row): ArenaRow[] => {
    const focal = focalById.get(row.id);
    return focal
      ? [
          {
            focal,
            calls: [],
            failedCalls: 0,
            ms: 0,
            decisions: [...decide(row)],
            ...(row.failure ? { failure: row.failure } : {}),
          },
        ]
      : [];
  });

const topPerKind = (decisions: readonly LinkDecision[]) =>
  [
    ...Map.groupBy(
      decisions,
      ({ level, target }) => `${level}:${subjectKind(target)}`
    ).values(),
  ].map((same) =>
    same.reduce((best, next) =>
      next.confidence > best.confidence ? next : best
    )
  );

const liveAt = (decisions: readonly LinkDecision[], threshold: number) =>
  decisions.filter(
    ({ abstain, confidence }) => !abstain && confidence >= threshold
  );

const metrics = (score: ReturnType<typeof scoreArena>, emitsWork: boolean) =>
  Object.fromEntries(
    SLICES.map((slice) => {
      const report = score.slices[slice];
      const work = emitsWork ? report?.work : report?.workFromExact;
      return [
        slice,
        Object.fromEntries(
          LEVELS.map((level) => {
            const chosen = level === "exact" ? report?.exact : work;
            return [
              level,
              {
                picks: chosen?.picks ?? 0,
                precision: chosen?.precision ?? null,
                recall: chosen?.recall ?? 0,
                gold: chosen?.gold ?? 0,
              },
            ];
          })
        ),
      ];
    })
  ) as Record<
    (typeof SLICES)[number],
    Record<
      (typeof LEVELS)[number],
      { picks: number; precision: number | null; recall: number; gold: number }
    >
  >;

const analyse = (
  stored: Stored,
  view: (typeof views)[keyof typeof views],
  emitsWork: boolean
) => {
  const rewritten =
    (decide: Decide): Decide =>
    (row) => {
      const focal = focalById.get(row.id);
      return focal ? view.rewrite(focal, decide(row)) : [];
    };
  const scoreWith = (decide: Decide) =>
    metrics(
      scoreArena(view.world, arena.familyOf, rowsOf(stored, rewritten(decide))),
      emitsWork
    );
  const curve = (decide: Decide) =>
    [
      ...new Set(
        stored.rows.flatMap((row) =>
          decide(row).map(({ confidence }) => confidence)
        )
      ),
    ]
      .sort((a, b) => a - b)
      .map((threshold) => ({
        threshold,
        ...scoreWith((row) => liveAt(decide(row), threshold)),
      }));
  const coverage = (points: ReturnType<typeof curve>) =>
    Object.fromEntries(
      SLICES.flatMap((slice) =>
        LEVELS.map((level) => [
          `${slice}.${level}`,
          Object.fromEntries(
            TARGETS.map((target) => {
              const best = points
                .map((point) => point[slice][level])
                .filter(
                  ({ precision, picks }) =>
                    picks > 0 && precision !== null && precision >= target
                )
                .reduce<{ recall: number; picks: number } | null>(
                  (top, next) =>
                    top === null || next.recall > top.recall ? next : top,
                  null
                );
              return [
                target,
                best && { recall: best.recall, picks: best.picks },
              ];
            })
          ),
        ])
      )
    );
  const own = curve((row) => row.decisions);
  const top = curve((row) =>
    topPerKind(row.decisions).map(({ abstain: _, ...decision }) => decision)
  );
  return {
    policy: scoreWith((row) => row.decisions),
    coverage: coverage(own),
    coverageTop1: coverage(top),
    curve: own,
    curveTop1: top,
  };
};

const runs = readdirSync(DIR)
  .filter((file) => RUN.test(file))
  .map((file) => {
    const [, arm = "", repeat = ""] = RUN.exec(file) ?? [];
    const stored = JSON.parse(readFileSync(join(DIR, file), "utf8")) as Stored;
    const emitsWork = stored.rows.some((row) =>
      row.decisions.some(({ level }) => level === "work")
    );
    return {
      arm,
      repeat: Number(repeat),
      file,
      failed: stored.score.failed,
      failedCalls: stored.score.failedCalls,
      jevCalls: stored.score.jevCalls,
      costUsd: stored.score.costUsd,
      emitsWork,
      raw: analyse(stored, views.raw, emitsWork),
      adjudicated: analyse(stored, views.adjudicated, emitsWork),
    };
  })
  .sort((a, b) => a.arm.localeCompare(b.arm) || a.repeat - b.repeat);

writeFileSync(
  process.argv[2] ?? "/tmp/stepback-analysis.json",
  JSON.stringify(runs)
);
const pct = (value: number | null) =>
  value === null ? "  -" : (value * 100).toFixed(0).padStart(3);
for (const run of runs) {
  const line = (view: "raw" | "adjudicated") => {
    const { policy, coverage } = run[view];
    return LEVELS.map(
      (level) =>
        `${level} ${pct(policy.all[level].precision)}/${pct(policy.all[level].recall)} free ${pct(policy["id-free"][level].precision)}/${pct(policy["id-free"][level].recall)} id ${pct(policy["id-bearing"][level].precision)}/${pct(policy["id-bearing"][level].recall)} @95 ${pct(coverage[`all.${level}`]?.[0.95]?.recall ?? 0)}`
    ).join(" | ");
  };
  process.stdout.write(
    `${run.arm.padEnd(24)} r${run.repeat} failed ${run.failed}/${run.failedCalls}\n  raw ${line("raw")}\n  adj ${line("adjudicated")}\n`
  );
}
