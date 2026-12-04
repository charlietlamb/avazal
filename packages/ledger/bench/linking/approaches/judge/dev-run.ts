import { execFileSync } from "node:child_process";
import { Duration, Effect, Schema } from "effect";
import { LinkJudge } from "../../../../src/links/judge";
import { asOfView } from "../../arena/as-of-view";
import { memoEmbedder } from "../../arena/embedder";
import {
  appendReceipt,
  approachCapUsd,
  arenaJudge,
  cacheFile,
  spendOf,
} from "../../arena/jev";
import { arenaTier, TIERS } from "../../arena/tiers";
import { percentile } from "../../cost";
import { scoreDev } from "./dev-score";
import { collectDecisions } from "./judge-approach";
import { variants } from "./packed-questions";

const slug = "judge";
const [tierArg, modeArg, repeatsArg] = process.argv.slice(2);
const tier = Schema.decodeUnknownSync(Schema.Literal(...TIERS))(tierArg);
const mode = Schema.decodeUnknownSync(Schema.Literal("dry", "cache", "live"))(
  modeArg ?? "dry"
);
if (mode === "live" && tier !== "L1") {
  throw new Error("Live judge runs are restricted to L1 dev");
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
const before = spendOf(cacheFile(slug));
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
    Effect.provide(arenaJudge(mode, slug)),
    Effect.provide(memoEmbedder),
    Effect.either
  )
);
const after = spendOf(cacheFile(slug));
const receipt = {
  mode,
  tier,
  split: "dev",
  approach: slug,
  head: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
  capUsd: approachCapUsd(slug),
  freshUsd: after.usd - before.usd,
  freshCalls: after.calls - before.calls,
  cumulativeUsd: after.usd,
};
if (mode === "live") {
  await Effect.runPromise(appendReceipt(receipt));
}
const report =
  result._tag === "Right"
    ? { receipt, variants: result.right }
    : { receipt, error: result.left.message };
process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
if (result._tag === "Left") {
  process.exitCode = 1;
}
