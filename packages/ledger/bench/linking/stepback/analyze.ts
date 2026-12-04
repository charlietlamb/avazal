import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { subjectKind } from "../../../src/links/subject-kind";
import type { LinkDecision } from "../arena/contract";
import { ARENA_RESULTS } from "../arena/jev";
import { type ArenaRow, scoreArena } from "../arena/score";
import { arenaTier } from "../arena/tiers";

interface StoredRow {
  readonly decisions: readonly LinkDecision[];
  readonly failure?: string;
  readonly id: string;
}

interface Stored {
  readonly rows: readonly StoredRow[];
  readonly score: ReturnType<typeof scoreArena>;
}

const DIR = join(ARENA_RESULTS, "stepback");
const SLICES = ["all", "id-bearing", "id-free"] as const;
const TARGETS = [0.95, 0.97, 0.99] as const;
const RUN = /^stepback\.(.+)-L1-dev-live-r(\d)-/u;

const arena = arenaTier("L1", "dev");
const focalById = new Map(arena.focals.map((focal) => [focal.id, focal]));

const rowsOf = (stored: Stored, decide: (row: StoredRow) => LinkDecision[]) =>
  stored.rows.map(
    (row): ArenaRow => ({
      focal: focalById.get(row.id) ?? arena.focals[0],
      calls: [],
      failedCalls: 0,
      ms: 0,
      decisions: decide(row),
      ...(row.failure ? { failure: row.failure } : {}),
    })
  );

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

type Level = "exact" | "work";

const metric = (
  score: ReturnType<typeof scoreArena>,
  slice: string,
  level: Level,
  workFromExact: boolean
) => {
  const report = score.slices[slice];
  const work = workFromExact ? report?.workFromExact : report?.work;
  const chosen = level === "exact" ? report?.exact : work;
  return {
    picks: chosen?.picks ?? 0,
    precision: chosen?.precision ?? null,
    recall: chosen?.recall ?? 0,
    gold: chosen?.gold ?? 0,
  };
};

const curve = (
  stored: Stored,
  decide: (row: StoredRow) => readonly LinkDecision[]
) => {
  const thresholds = [
    ...new Set(
      stored.rows.flatMap((row) =>
        decide(row).map(({ confidence }) => confidence)
      )
    ),
  ].sort((a, b) => a - b);
  const emitsWork = stored.rows.some((row) =>
    decide(row).some(({ level }) => level === "work")
  );
  return thresholds.map((threshold) => {
    const score = scoreArena(
      arena.world,
      arena.familyOf,
      rowsOf(stored, (row) => liveAt(decide(row), threshold))
    );
    return {
      threshold,
      ...Object.fromEntries(
        SLICES.map((slice) => [
          slice,
          {
            exact: metric(score, slice, "exact", false),
            work: metric(score, slice, "work", !emitsWork),
          },
        ])
      ),
    } as { threshold: number } & Record<
      (typeof SLICES)[number],
      Record<Level, ReturnType<typeof metric>>
    >;
  });
};

const coverageAt = (points: ReturnType<typeof curve>) =>
  Object.fromEntries(
    SLICES.flatMap((slice) =>
      (["exact", "work"] as const).map((level) => [
        `${slice}.${level}`,
        Object.fromEntries(
          TARGETS.map((target) => {
            const ok = points
              .map((point) => point[slice][level])
              .filter(
                ({ precision, picks }) =>
                  picks > 0 && precision !== null && precision >= target
              );
            const best = ok.reduce<(typeof ok)[number] | undefined>(
              (top, next) =>
                top === undefined || next.recall > top.recall ? next : top,
              undefined
            );
            return [
              target,
              best ? { recall: best.recall, picks: best.picks } : null,
            ];
          })
        ),
      ])
    )
  );

const files = readdirSync(DIR).filter((file) => RUN.test(file));
const runs = files.map((file) => {
  const [, arm = "", repeat = ""] = RUN.exec(file) ?? [];
  const stored = JSON.parse(readFileSync(join(DIR, file), "utf8")) as Stored;
  const own = curve(stored, (row) => row.decisions);
  const top = curve(stored, (row) =>
    topPerKind(row.decisions).map(({ abstain: _, ...decision }) => decision)
  );
  const emitsWork = stored.rows.some((row) =>
    row.decisions.some(({ level }) => level === "work" && !row.failure)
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
    policy: Object.fromEntries(
      SLICES.map((slice) => [
        slice,
        {
          exact: metric(stored.score, slice, "exact", false),
          work: metric(stored.score, slice, "work", false),
          workFromExact: metric(stored.score, slice, "work", true),
        },
      ])
    ),
    coverage: coverageAt(own),
    coverageTop1: coverageAt(top),
    curve: own.map((point) => ({
      t: point.threshold,
      e: [point.all.exact.precision, point.all.exact.recall],
      w: [point.all.work.precision, point.all.work.recall],
      ef: [point["id-free"].exact.precision, point["id-free"].exact.recall],
      wf: [point["id-free"].work.precision, point["id-free"].work.recall],
    })),
    curveTop1: top.map((point) => ({
      t: point.threshold,
      e: [point.all.exact.precision, point.all.exact.recall],
      w: [point.all.work.precision, point.all.work.recall],
      ef: [point["id-free"].exact.precision, point["id-free"].exact.recall],
      wf: [point["id-free"].work.precision, point["id-free"].work.recall],
    })),
  };
});

writeFileSync(
  process.argv[2] ?? "/tmp/stepback-analysis.json",
  JSON.stringify(runs, null, 1)
);
for (const run of runs.sort(
  (a, b) => a.arm.localeCompare(b.arm) || a.repeat - b.repeat
)) {
  const pct = (value: number | null) =>
    value === null ? "-" : (value * 100).toFixed(1);
  const all = run.policy.all;
  const work = run.emitsWork ? all.work : all.workFromExact;
  process.stdout.write(
    `${run.arm} r${run.repeat} failed=${run.failed}/${run.failedCalls} exact ${pct(all.exact.precision)}/${pct(all.exact.recall)} work${run.emitsWork ? "" : "(fromExact)"} ${pct(work.precision)}/${pct(work.recall)} cov@.95 exact=${JSON.stringify(run.coverage["all.exact"][0.95])} work=${JSON.stringify(run.coverage["all.work"][0.95])} top1 exact=${JSON.stringify(run.coverageTop1["all.exact"][0.95])}\n`
  );
}
