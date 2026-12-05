import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Effect, Schema } from "effect";
import { LinkJudge } from "../../../src/links/judge";
import type { LinkEmbedder } from "../../../src/links/semantic";
import { variants as contextVariants } from "../approaches/context";
import { syntheticFixtures } from "../approaches/context/synthetic-fixture";
import {
  type SyntheticRow,
  scoreSynthetic,
} from "../approaches/context/synthetic-score";
import { variants } from "../approaches/stepback";
import { listwise } from "../approaches/stepback/listwise";
import { asOfView } from "../arena/as-of-view";
import type { AsOfView, LinkApproach, LinkDecision } from "../arena/contract";
import { decideRow } from "../arena/decide";
import { memoEmbedder } from "../arena/embedder";
import {
  ARENA_RESULTS,
  appendReceipt,
  arenaJudge,
  jevMode,
  runSpend,
} from "../arena/jev";
import { scoreArena } from "../arena/score";
import { arenaTier } from "../arena/tiers";

const SLUG = "stepback";
const { experiment, repeat } = Schema.decodeUnknownSync(
  Schema.Struct({
    experiment: Schema.Literal("oracle", "synthetic"),
    repeat: Schema.NumberFromString.pipe(Schema.int(), Schema.between(1, 9)),
  })
)({ experiment: process.argv[2], repeat: process.argv[3] ?? "1" });

const SYNTHETIC_ARMS: Readonly<Record<string, LinkApproach>> = {
  baseline: variants.baseline as LinkApproach,
  listwise: variants.listwise as LinkApproach,
  "listwise-companion": variants["listwise-companion"] as LinkApproach,
  "context-plain": contextVariants.plain as LinkApproach,
};

const workFromExact = (
  view: AsOfView,
  decisions: readonly LinkDecision[]
): LinkDecision[] =>
  decisions.some(({ level }) => level === "work")
    ? []
    : decisions.flatMap((decision) => {
        if (decision.level !== "exact" || decision.abstain) {
          return [];
        }
        const item = view
          .workItems()
          .find(({ anchor, subjects }) =>
            [anchor, ...subjects].includes(decision.target)
          );
        return [
          {
            ...decision,
            level: "work" as const,
            target: item?.anchor ?? decision.target,
          },
        ];
      });

const oracle = Effect.gen(function* () {
  const jev = yield* LinkJudge;
  const { world, focals, familyOf } = yield* Effect.promise(() =>
    arenaTier("L1", "dev")
  );
  const { links, itemsOf } = world.truth;
  const approach = listwise((focalSubject) => {
    const items = new Set(
      links
        .filter(({ fromSubject }) => fromSubject === focalSubject)
        .map(({ workItem }) => workItem)
    );
    return items.size
      ? (subject) => [...itemsOf(subject)].some((item) => items.has(item))
      : undefined;
  });
  const rows = yield* Effect.forEach(focals, (focal) =>
    decideRow(
      approach,
      focal,
      asOfView(world.inputs, world.set.people, focal),
      jev
    )
  );
  return {
    corpus: "arena-L1",
    score: scoreArena(world, familyOf, rows),
    rows: rows.map(({ focal, decisions, failedCalls, failure }) => ({
      id: focal.id,
      focal: focal.subject,
      decisions,
      failedCalls,
      ...(failure ? { failure } : {}),
    })),
  };
});

const synthetic = Effect.gen(function* () {
  const jev = yield* LinkJudge;
  const arms = yield* Effect.forEach(
    Object.entries(SYNTHETIC_ARMS),
    ([arm, approach]) =>
      Effect.forEach(
        syntheticFixtures,
        ({ family, focal, gold, view }) =>
          decideRow(approach, focal, view, jev).pipe(
            Effect.map((row) => ({
              family,
              gold,
              id: focal.id,
              failedCalls: row.failedCalls,
              calls: row.calls.length,
              ...(row.failure ? { failure: row.failure } : {}),
              decisions: [
                ...row.decisions,
                ...workFromExact(view, row.decisions),
              ],
            }))
          ),
        { concurrency: 8 }
      ).pipe(
        Effect.map((rows) => {
          const clean: SyntheticRow[] = rows.filter((row) => !row.failure);
          return {
            arm,
            failed: rows.length - clean.length,
            failedCalls: rows.reduce((sum, row) => sum + row.failedCalls, 0),
            jevCalls: rows.reduce((sum, row) => sum + row.calls, 0),
            score: scoreSynthetic(clean),
            families: Object.fromEntries(
              [...Map.groupBy(clean, ({ family }) => family)].map(
                ([family, group]) => [family, scoreSynthetic(group)]
              )
            ),
            rows,
          };
        })
      )
  );
  return { corpus: "synthetic-context-v1", arms };
});

const mode = await Effect.runPromise(jevMode(process.argv.includes("--dry")));
const startedAt = new Date().toISOString();
const run = `${SLUG}.${experiment}`;
const runId = `${run}@${startedAt}`;
const path = join(
  ARENA_RESULTS,
  SLUG,
  `${run}-${mode}-r${repeat}-${startedAt.replace(/[:.]/gu, "-")}.json`
);
const receipt = {
  runId,
  approach: SLUG,
  variant: experiment,
  repeat,
  mode,
  head: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
  result: path,
};
await Effect.runPromise(
  appendReceipt(SLUG, { ...receipt, at: startedAt, status: "started" })
);
const program: Effect.Effect<object, unknown, LinkJudge | LinkEmbedder> =
  experiment === "oracle" ? oracle : synthetic;
const result = await Effect.runPromise(
  program.pipe(
    Effect.provide(arenaJudge(mode, SLUG, runId, repeat)),
    Effect.provide(memoEmbedder)
  )
);
const text = `${JSON.stringify({ experiment, mode, repeat, ...result }, null, 1)}\n`;
mkdirSync(join(ARENA_RESULTS, SLUG), { recursive: true });
writeFileSync(path, text, { flag: "wx" });
await Effect.runPromise(
  appendReceipt(SLUG, {
    ...receipt,
    at: new Date().toISOString(),
    status: "completed",
    resultSha256: createHash("sha256").update(text).digest("hex"),
    spend: runSpend(SLUG, runId),
  })
);
process.stdout.write(`${path}\n`);
