import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { Duration, Effect, Schema } from "effect";
import { LinkJudge } from "../../../src/links/judge";
import { collectDecisions } from "../approaches/judge/judge-approach";
import { variants } from "../approaches/judge/packed-questions";
import { asOfView } from "../arena/as-of-view";
import { memoEmbedder } from "../arena/embedder";
import { arenaJudge, JEV_CACHE, runSpend } from "../arena/jev";
import { arenaTier } from "../arena/tiers";
import { percentile } from "../cost";
import { cacheSpend } from "../jev-disk";
import { scoreDev } from "./dev-score";

const slug = "judge";
const cacheFile = `arena-${slug}.jsonl`;
const runId = randomUUID();
const [tierArg, modeArg, repeatsArg] = process.argv.slice(2);
const tier = Schema.decodeUnknownSync(Schema.Literal("L1", "L2", "L3"))(
  tierArg
);
const mode = Schema.decodeUnknownSync(Schema.Literal("dry", "cache", "live"))(
  modeArg ?? "dry"
);
if (tier !== "L1" && mode !== "dry") {
  throw new Error("L2 and L3 judge spike runs are dry-only");
}
const repeats =
  repeatsArg === undefined
    ? 0
    : Schema.decodeUnknownSync(Schema.Int.pipe(Schema.between(1, 50)))(
        Number(repeatsArg)
      );
const selected = repeats > 0 ? variants : variants.slice(0, 7);
const trials = selected.flatMap((variant) =>
  Array.from({ length: repeats || 1 }, (_, index) => ({
    variant,
    replicate: repeats ? index + 1 : undefined,
  }))
);
const arena = await arenaTier(tier, "dev");
const { world, focals } = arena;
let calls = 0;
let cached = 0;
let costUsd = 0;

const runVariant = ({ variant, replicate }: (typeof trials)[number]) =>
  Effect.gen(function* () {
    const beforeVariant = { calls, cached, costUsd };
    const jev = yield* LinkJudge;
    const rows = yield* Effect.forEach(
      focals,
      (focal) =>
        collectDecisions(
          focal,
          asOfView(world.inputs, world.set.people, focal),
          {
            model: jev.model,
            decide: (state, questions) =>
              jev.decide(state, questions).pipe(
                Effect.tap(({ cached: replayed, costUsd: cost }) =>
                  Effect.sync(() => {
                    calls += 1;
                    cached += Number(replayed === true);
                    costUsd += cost;
                  })
                )
              ),
          },
          variant,
          replicate
        ).pipe(
          Effect.either,
          Effect.timed,
          Effect.map(([duration, result]) => ({
            focal,
            decisions: result._tag === "Right" ? result.right : [],
            failed: result._tag === "Left",
            error: result._tag === "Left" ? result.left.message : undefined,
            ms: Duration.toMillis(duration),
          }))
        ),
      { concurrency: repeats ? 6 : 1 }
    );
    const errors = rows.flatMap(({ error }) =>
      error === undefined ? [] : [error]
    );
    return {
      variant,
      replicate,
      errors: Object.fromEntries(
        Array.from(
          Map.groupBy(errors, (error) => error),
          ([error, entries]) => [error, entries.length]
        )
      ),
      focals: rows.length,
      calls: calls - beforeVariant.calls,
      cachedCalls: cached - beforeVariant.cached,
      costUsd: costUsd - beforeVariant.costUsd,
      costPerFocalUsd: (costUsd - beforeVariant.costUsd) / rows.length,
      p95Ms: percentile(
        rows.map(({ ms }) => ms),
        0.95
      ),
      scores: yield* scoreDev(arena, rows, variant),
    };
  });

const result = await Effect.runPromise(
  Effect.forEach(trials, runVariant).pipe(
    Effect.provide(arenaJudge(mode, slug, runId)),
    Effect.provide(memoEmbedder),
    Effect.either
  )
);
const spend = runSpend(slug, runId);
const cachedUsd = cacheSpend(JEV_CACHE, (name) => name === cacheFile).usd;
const receipt = {
  runId,
  mode,
  tier,
  split: "dev",
  approach: slug,
  head: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
  capUsd: spend.slug.capUsd,
  freshUsd: spend.run.usd,
  freshCalls: spend.run.attempts,
  cumulativeUsd: Math.max(spend.slug.usd, cachedUsd),
};
const report =
  result._tag === "Right"
    ? { receipt, variants: result.right }
    : { receipt, error: result.left.message };
process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
if (result._tag === "Left") {
  process.exitCode = 1;
}
