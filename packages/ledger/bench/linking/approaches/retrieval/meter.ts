import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { Clock, Effect } from "effect";
import type { LinkJudge } from "../../../../src/links/judge";
import {
  ARENA_JUDGE,
  arenaJudge,
  jevMode,
  slugSpend,
  spendOf,
} from "../../arena/jev";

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
    const before = slugSpend(slug);
    const previousUsd = Math.max(before.usd, spendOf(file).usd);
    if (
      process.cwd() !== resolve(import.meta.dir, "../../../..") ||
      before.capUsd > 1.5
    ) {
      return yield* Effect.die(
        new Error(
          "Run from packages/ledger with the retrieval cap at or below $1.50"
        )
      );
    }
    const result = yield* program.pipe(Effect.provide(arenaJudge(mode, slug)));
    const after = slugSpend(slug);
    const at = new Date(yield* Clock.currentTimeMillis).toISOString();
    return {
      split: "dev",
      tier: "L1",
      mode,
      result,
      receipt: {
        at,
        slug,
        model: ARENA_JUDGE,
        head: execFileSync("git", ["rev-parse", "HEAD"], {
          encoding: "utf8",
        }).trim(),
        capUsd: after.capUsd,
        cacheFile: file,
        previousUsd,
        freshUsd: mode === "live" ? after.usd - previousUsd : 0,
        freshCalls: after.attempts - before.attempts,
        failedCalls: after.failed - before.failed,
        cumulativeUsd: Math.max(after.usd, previousUsd),
      },
    };
  });
