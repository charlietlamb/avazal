import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Cause, Clock, Effect } from "effect";
import { variants } from "../approaches/context/index";
import type { Mode } from "../approaches/context/shortlist";
import { releaseLock, tryLock } from "../arena/file-lock";
import {
  appendReceipt,
  arenaJudge,
  JEV_CACHE,
  jevMode,
  runSpend,
} from "../arena/jev";
import { runIdentity } from "../arena/run-id";
import { syntheticFixtures } from "./synthetic-fixture";
import { syntheticTrial } from "./synthetic-trial";

const slug = "context";
const lock = join(JEV_CACHE, ".synthetic-context.lock");
const corpus = "synthetic-context-v1";
const split = "dev";
const digest = (text: string) =>
  createHash("sha256").update(text).digest("hex");
const timestamp = Clock.currentTimeMillis.pipe(
  Effect.map((ms) => new Date(ms).toISOString())
);
const schedule = [1, 2, 3].flatMap((repeat) =>
  (Object.keys(variants) as Mode[]).map((variant) => ({ repeat, variant }))
);

const runVariant = (
  trials: Parameters<typeof syntheticTrial>[0],
  {
    repeat,
    variant,
    result,
    mode,
    head,
    datasetSha256,
  }: {
    readonly repeat: number;
    readonly variant: Mode;
    readonly result: string;
    readonly mode: "dry" | "live";
    readonly head: string;
    readonly datasetSha256: string;
  }
) =>
  Effect.gen(function* () {
    const dry = mode === "dry";
    const startedAt = yield* timestamp;
    const { runId } = runIdentity({
      run: `${slug}.${variant}`,
      tier: corpus,
      split,
      mode,
      repeat,
      startedAt,
    });
    const receipt = {
      runId,
      corpus,
      datasetSha256,
      split,
      approach: slug,
      variant,
      repeat,
      mode,
      head,
      result,
      focals: trials.length,
    };
    if (!dry) {
      yield* appendReceipt(slug, {
        ...receipt,
        at: startedAt,
        status: "started",
      });
    }
    const outcome = yield* Effect.exit(
      syntheticTrial(trials, variant, repeat, dry).pipe(
        Effect.provide(arenaJudge(mode, slug, runId)),
        Effect.map((trial) => {
          const body = `${JSON.stringify(trial)}\n`;
          writeFileSync(result, body, { flag: "wx" });
          return {
            resultSha256: digest(body),
            failed: 0,
            cached: trial.rows.reduce((sum, row) => sum + row.cached, 0),
            jevCalls: dry
              ? 0
              : trial.rows.reduce((sum, row) => sum + row.calls, 0),
          };
        })
      )
    );
    const spend = runSpend(slug, runId);
    const at = yield* timestamp;
    const final = {
      ...receipt,
      at,
      spend,
      ...(outcome._tag === "Failure"
        ? { status: "aborted", reason: Cause.pretty(outcome.cause) }
        : { status: "completed", ...outcome.value }),
    };
    if (!dry) {
      yield* appendReceipt(slug, final);
    }
    if (import.meta.main) {
      process.stdout.write(`${JSON.stringify(final)}\n`);
    }
    if (outcome._tag === "Failure") {
      return yield* Effect.failCause(outcome.cause);
    }
  });

export const runSynthetic = (
  trials: Parameters<typeof syntheticTrial>[0],
  { dry, outputRoot }: { readonly dry: boolean; readonly outputRoot: string }
) =>
  Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        if (trials.length < 150) {
          throw new Error("Expected at least 150 synthetic dev chains");
        }
        const mode = yield* jevMode(dry);
        if (mode === "cache") {
          throw new Error(
            "Synthetic repeats require TYPESAFE_API_KEY or --dry"
          );
        }
        if (!dry) {
          yield* Effect.acquireRelease(
            Effect.sync(() => {
              if (!tryLock(lock, Number.POSITIVE_INFINITY)) {
                throw new Error("Another synthetic context run holds the lock");
              }
            }),
            () => Effect.sync(() => releaseLock(lock))
          );
        }
        const datasetSha256 = digest(
          JSON.stringify(
            trials.map(({ view, ...trial }) => ({
              ...trial,
              events: view.events,
              links: view.links(),
              work: view.workItems(),
            }))
          )
        );
        const head = execFileSync("git", ["rev-parse", "HEAD"], {
          encoding: "utf8",
        }).trim();
        const results = join(
          outputRoot,
          `synthetic-context-${mode}-${datasetSha256.slice(0, 12)}`
        );
        mkdirSync(results, { recursive: true });
        const runs = schedule.map(({ repeat, variant }) => {
          const result = join(results, `${repeat}-${variant}.json`);
          if (existsSync(result)) {
            throw new Error(`Refusing to overwrite ${result}`);
          }
          return { repeat, variant, result };
        });
        const before = runSpend(slug, "").slug;
        for (const { repeat, variant, result } of runs) {
          yield* runVariant(trials, {
            repeat,
            variant,
            result,
            mode,
            head,
            datasetSha256,
          });
        }
        return {
          datasetSha256,
          mode,
          before,
          after: runSpend(slug, "").slug,
          results,
        };
      })
    )
  );

if (import.meta.main) {
  const outcome = await runSynthetic(syntheticFixtures, {
    dry: process.argv.includes("--dry"),
    outputRoot: "../../.hoplite/artifacts",
  });
  process.stdout.write(`${JSON.stringify(outcome)}\n`);
}
