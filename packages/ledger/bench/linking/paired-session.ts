import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  appendFileSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { Config, Effect, Schema } from "effect";
import type { LinkJudge } from "../../src/links/judge";
import { releaseLock, tryLock } from "./arena/file-lock";
import { newRunId } from "./arena/run-id";
import {
  JEV_CACHE as CACHE,
  ARENA_JUDGE as JUDGE,
  liveJevLayer,
  GATED_RUNS as logPath,
  runSpend,
} from "./arena/jev";
import { comparisonArms } from "./paired-judge";
import type { ArmConfig } from "./paired-results";
import prior from "./results/jev-spend.json";

const RESULTS = "bench/linking/results";
const INCREMENT = 10;
const RUN = "paired-scenarios";
const FILE = `${RUN}.jsonl`;
const LOCK_TTL_MS = 6 * 3_600_000;
const P = Schema.Number.pipe(Schema.between(0, 1));
const Rules = Schema.Record({
  key: Schema.String,
  value: Schema.Struct({
    bar: Schema.optional(P),
    platt: Schema.optional(
      Schema.Tuple(Schema.Number, Schema.Number, Schema.Number)
    ),
  }),
});
const Frozen = Schema.Struct({
  judge: Schema.Literal(JUDGE),
  retrieval: Schema.Literal("hybrid-24h"),
  arms: Schema.Record({ key: Schema.Literal(...comparisonArms), value: Rules }),
});
type Frozen = typeof Frozen.Type;

export const fitComparison = (
  entries: readonly (readonly [string, ArmConfig])[]
) => Schema.decodeUnknownSync(Frozen.fields.arms)(Object.fromEntries(entries));

const path = `${RESULTS}/frozen-${RUN}.json`;
const stamp = () => new Date().toISOString();
const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const serialize = (value: unknown) => `${JSON.stringify(value, null, 1)}\n`;
const log = (value: object) =>
  appendFileSync(logPath, `${JSON.stringify(value)}\n`);

const spendOf = (runId: string) => ({
  model: JUDGE,
  arms: comparisonArms,
  priorUsd: prior.usd,
  ...runSpend(RUN, runId),
});

const resultPath = (mode: "dev" | "gate", startedAt: string) =>
  `${RESULTS}/${RUN}-${mode}-${startedAt.replace(/[:.]/gu, "-")}.json`;

export const pairedSession = async <
  A extends {
    arms: Frozen["arms"];
    failedCalls: number;
    freshCalls: number;
    result: unknown;
  },
>(
  mode: "dev" | "gate",
  run: (frozen: Frozen | undefined) => Effect.Effect<A, never, LinkJudge>
) => {
  await Effect.runPromise(
    Config.redacted("TYPESAFE_API_KEY").pipe(Effect.asVoid)
  );
  mkdirSync(CACHE, { recursive: true });
  const lock = `${CACHE}/${RUN}.lock.jsonl`;
  if (!tryLock(lock, LOCK_TTL_MS)) {
    throw new Error(`Another paired session holds ${lock}`);
  }
  try {
    const startedAt = stamp();
    const runId = newRunId(RUN, startedAt);
    const frozenText = mode === "gate" ? readFileSync(path, "utf8") : undefined;
    const frozen =
      frozenText &&
      Schema.decodeUnknownSync(Schema.parseJson(Frozen))(frozenText);
    const split = frozenText ? "holdout" : "dev";
    const record = {
      runId,
      corpus: RUN,
      split,
      judge: JUDGE,
      head: execFileSync("git", ["rev-parse", "HEAD"], {
        encoding: "utf8",
      }).trim(),
      ...(frozenText ? { configSha256: hash(frozenText) } : {}),
    };
    if (
      frozenText &&
      readFileSync(logPath, "utf8")
        .split("\n")
        .filter(Boolean)
        .some((line) => {
          const entry = JSON.parse(line);
          return entry.corpus === RUN && entry.split !== "dev";
        })
    ) {
      throw new Error("Held-out scenario gate already attempted");
    }
    log({ ...record, at: startedAt, status: "started" });
    const exit = await Effect.runPromiseExit(
      run(frozen || undefined).pipe(
        Effect.provide(liveJevLayer(RUN, INCREMENT, runId, FILE))
      )
    );
    if (exit._tag === "Failure") {
      log({ ...record, at: stamp(), status: "aborted", spend: spendOf(runId) });
      throw new Error("Paired Jev run was aborted", { cause: exit.cause });
    }
    const out = exit.value;
    const spendReceipt = spendOf(runId);
    const result = resultPath(mode, startedAt);
    const resultText = serialize({
      result: out.result,
      spend: spendReceipt,
      freshCalls: out.freshCalls,
      failedCalls: out.failedCalls,
    });
    writeFileSync(result, resultText, { flag: "wx" });
    log({
      ...record,
      at: stamp(),
      status: out.failedCalls ? "incomplete" : "completed",
      result,
      resultSha256: hash(resultText),
      freshCalls: out.freshCalls,
      failedCalls: out.failedCalls,
      spend: spendReceipt,
    });
    if (!(frozenText || out.failedCalls)) {
      const config = Schema.decodeUnknownSync(Frozen)({
        judge: JUDGE,
        retrieval: "hybrid-24h",
        arms: out.arms,
      });
      writeFileSync(path, serialize(config));
    }
    if (out.failedCalls) {
      throw new Error(
        `Incomplete comparison: ${out.failedCalls} failed calls; see ${result}`
      );
    }
    return result;
  } finally {
    releaseLock(lock);
  }
};
