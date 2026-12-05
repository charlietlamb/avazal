import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { Effect, Schema } from "effect";
import { LinkDecision } from "../arena/contract";

class RunRejected extends Schema.TaggedError<RunRejected>()("RunRejected", {
  file: Schema.String,
  reason: Schema.String,
}) {}

const Row = Schema.Struct({
  id: Schema.String,
  decisions: Schema.Array(LinkDecision),
  failedCalls: Schema.Int.pipe(Schema.nonNegative()),
  ms: Schema.Number,
  failure: Schema.optional(Schema.Unknown),
});

const RunFile = Schema.Struct({
  tier: Schema.String,
  split: Schema.String,
  mode: Schema.String,
  rows: Schema.Array(Row),
});

const Receipt = Schema.Struct({
  runId: Schema.String,
  status: Schema.String,
  resultSha256: Schema.optional(Schema.String),
  spend: Schema.optional(
    Schema.Struct({ run: Schema.Struct({ usd: Schema.Number }) })
  ),
});

interface Expected {
  readonly focalIds: readonly string[];
  readonly split: string;
  readonly tier: string;
}

interface LoadedRun {
  readonly decisionsOf: (id: string) => readonly LinkDecision[];
  readonly mode: string;
  readonly ms: readonly number[];
  readonly runId: string;
  readonly spendUsd: number;
}

const receiptOf = (file: string, sha: string) => {
  const path = join(dirname(file), "receipts.jsonl");
  const lines = existsSync(path)
    ? readFileSync(path, "utf8").split("\n").filter(Boolean)
    : [];
  return lines
    .map((line) => Schema.decodeUnknownOption(Receipt)(JSON.parse(line)))
    .flatMap((receipt) => (receipt._tag === "Some" ? [receipt.value] : []))
    .find(({ resultSha256 }) => resultSha256 === sha);
};

export const loadRun = (file: string, expected: Expected) =>
  Effect.gen(function* () {
    const reject = (reason: string) => new RunRejected({ file, reason });
    const text = yield* Effect.try({
      try: () => readFileSync(file, "utf8"),
      catch: () => reject("unreadable"),
    });
    const run = yield* Schema.decodeUnknown(Schema.parseJson(RunFile))(
      text
    ).pipe(Effect.mapError(() => reject("malformed run file")));
    if (run.tier !== expected.tier || run.split !== expected.split) {
      return yield* reject(
        `is ${run.tier}/${run.split}, expected ${expected.tier}/${expected.split}`
      );
    }
    const failed = run.rows.filter(
      ({ failure, failedCalls }) => failure !== undefined || failedCalls > 0
    );
    if (failed.length) {
      return yield* reject(`${failed.length} failed rows`);
    }
    const byId = new Map(run.rows.map((row) => [row.id, row.decisions]));
    const focals = new Set(expected.focalIds);
    const missing = expected.focalIds.filter((id) => !byId.has(id));
    const unexpected = [...byId.keys()].filter((id) => !focals.has(id));
    if (missing.length || unexpected.length || byId.size !== run.rows.length) {
      return yield* reject(
        `${missing.length} focals missing, ${unexpected.length} unexpected, ${run.rows.length - byId.size} duplicate rows`
      );
    }
    const sha = createHash("sha256").update(text).digest("hex");
    const receipt = receiptOf(file, sha);
    if (receipt?.status !== "completed" || !receipt.spend) {
      return yield* reject("no completed receipt matches this file's hash");
    }
    return {
      mode: run.mode,
      runId: receipt.runId,
      spendUsd: receipt.spend.run.usd,
      ms: run.rows.map(({ ms }) => ms),
      decisionsOf: (id: string) => byId.get(id) ?? [],
    } satisfies LoadedRun;
  });
