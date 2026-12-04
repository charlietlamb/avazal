import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  appendFileSync,
  mkdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { Config, Effect, Schema } from "effect";
import type { LinkJudge } from "../../src/links/judge";
import {
  JEV_CACHE as CACHE,
  headroomUsd,
  ARENA_JUDGE as JUDGE,
  liveJevLayer,
  GATED_RUNS as logPath,
  spendOf,
} from "./arena/jev";
import { comparisonArms } from "./paired-judge";
import type { ArmConfig } from "./paired-results";
import prior from "./results/jev-spend.json";

const RESULTS = "bench/linking/results";
const INCREMENT = 10;
const RUN = "paired-scenarios";
const FILE = `${RUN}.jsonl`;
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

const spend = () => ({
  paired: spendOf(FILE),
  maxUsd: headroomUsd(FILE, INCREMENT),
});
const layer = (maxUsd: number) => liveJevLayer(FILE, maxUsd);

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
  writeFileSync(lock, "", { flag: "wx" });
  try {
    const { paired, maxUsd } = spend();
    if (maxUsd < 0 || !Number.isFinite(maxUsd)) {
      throw new Error("Jev spend exceeds the paired or historical cap");
    }
    const frozenText = mode === "gate" ? readFileSync(path, "utf8") : undefined;
    const frozen =
      frozenText &&
      Schema.decodeUnknownSync(Schema.parseJson(Frozen))(frozenText);
    const record = frozenText
      ? {
          corpus: RUN,
          split: "holdout",
          judge: JUDGE,
          head: execFileSync("git", ["rev-parse", "HEAD"], {
            encoding: "utf8",
          }).trim(),
          configSha256: hash(frozenText),
        }
      : undefined;
    if (record) {
      if (
        readFileSync(logPath, "utf8")
          .split("\n")
          .filter(Boolean)
          .some((line) => JSON.parse(line).corpus === RUN)
      ) {
        throw new Error("Held-out scenario gate already attempted");
      }
      log({ ...record, at: stamp(), status: "started" });
    }
    const exit = await Effect.runPromiseExit(
      run(frozen || undefined).pipe(Effect.provide(layer(maxUsd)))
    );
    const after = spend().paired;
    const spendReceipt = {
      model: JUDGE,
      arms: comparisonArms,
      pairedUsd: after.usd,
      priorUsd: prior.usd,
      freshUsd: after.usd - paired.usd,
    };
    if (exit._tag === "Failure") {
      if (record) {
        log({
          ...record,
          at: stamp(),
          status: "aborted",
          freshCalls: after.calls - paired.calls,
          spend: spendReceipt,
        });
      }
      throw new Error("Paired Jev run was aborted", { cause: exit.cause });
    }
    const out = exit.value;
    const result = `${RESULTS}/${RUN}-${mode}.json`;
    const resultText = serialize({
      result: out.result,
      spend: spendReceipt,
      freshCalls: out.freshCalls,
      failedCalls: out.failedCalls,
    });
    writeFileSync(result, resultText);
    if (record) {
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
    } else if (!out.failedCalls) {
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
    unlinkSync(lock);
  }
};
