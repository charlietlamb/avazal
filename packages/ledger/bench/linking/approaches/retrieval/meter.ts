import { resolve } from "node:path";
import { Clock, Config, Effect } from "effect";
import type { LinkJudge } from "../../../../src/links/judge";
import { ARENA_JUDGE, arenaJudge, jevMode, runSpend } from "../../arena/jev";
import { runIdentity } from "../../arena/run-id";

const slug = "retrieval";
const file = `arena-${slug}.jsonl`;

export const repeats = [1, 2, 3] as const;

export const repeatState = (state: unknown, repeat: number) =>
  typeof state === "object" && state !== null && !Array.isArray(state)
    ? { ...state, benchmarkRepeat: repeat }
    : { evidence: state, benchmarkRepeat: repeat };

export const withReceipt = <A, E>(program: Effect.Effect<A, E, LinkJudge>) =>
  Effect.gen(function* () {
    const mode = yield* jevMode(process.argv.includes("--dry"));
    const head = yield* Config.string("RETRIEVAL_HEAD");
    const split = "dev";
    const tier = "L1";
    const startedAt = new Date(yield* Clock.currentTimeMillis).toISOString();
    const { runId } = runIdentity({
      run: slug,
      tier,
      split,
      mode,
      repeat: 1,
      startedAt,
    });
    const before = runSpend(slug, runId);
    if (
      process.cwd() !== resolve(import.meta.dir, "../../../..") ||
      before.slug.capUsd > 1.5
    ) {
      return yield* Effect.die(
        new Error(
          "Run from packages/ledger with the retrieval cap at or below $1.50"
        )
      );
    }
    const result = yield* program.pipe(
      Effect.provide(arenaJudge(mode, slug, runId))
    );
    const spend = runSpend(slug, runId);
    const at = new Date(yield* Clock.currentTimeMillis).toISOString();
    return {
      split,
      tier,
      mode,
      result,
      receipt: {
        at,
        runId,
        slug,
        model: ARENA_JUDGE,
        head,
        capUsd: spend.slug.capUsd,
        cacheFile: file,
        freshUsd: spend.run.usd,
        freshCalls: spend.run.attempts,
        failedCalls: spend.run.failed,
        cumulativeUsd: spend.slug.usd,
      },
    };
  });
