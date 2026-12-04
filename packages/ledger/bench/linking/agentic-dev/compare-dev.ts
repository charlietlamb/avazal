import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { Cause, Clock, Effect, Schema } from "effect";
import {
  appendReceipt,
  arenaJudge,
  type JevMode,
  jevMode,
  runSpend,
} from "../arena/jev";
import { runIdentity } from "../arena/run-id";
import { type Arena, arenaTier } from "../arena/tiers";
import { compare } from "./comparison";
import { comparisonReport } from "./report";
import { sweep } from "./sweep";

const slug = "agentic";

export const runComparison = (arena: Arena, mode: JevMode, runId: string) =>
  compare(arena).pipe(
    Effect.provide(arenaJudge(mode, slug, runId)),
    Effect.map((paired) => comparisonReport(arena, paired))
  );

if (import.meta.main) {
  const tier = Schema.decodeUnknownSync(Schema.Literal("L1", "L2", "L3"))(
    process.argv[2]
  );
  const resultPath = Schema.decodeUnknownSync(Schema.String)(process.argv[3]);
  const repeatArg = process.argv
    .find((arg) => arg.startsWith("--sweep-repeat="))
    ?.slice("--sweep-repeat=".length);
  const repeat =
    repeatArg === undefined
      ? undefined
      : Number(
          Schema.decodeUnknownSync(Schema.Literal("0", "1", "2"))(repeatArg)
        );
  const split = "dev";
  const arena = arenaTier(tier, split);
  const mode = await Effect.runPromise(jevMode(process.argv.includes("--dry")));
  const now = () =>
    Effect.runPromise(Clock.currentTimeMillis).then((ms) =>
      new Date(ms).toISOString()
    );
  const startedAt = await now();
  const { runId } = runIdentity({
    run: slug,
    tier,
    split,
    mode,
    repeat: repeat ?? 0,
    startedAt,
  });
  const receipt = {
    runId,
    corpus: `arena-${tier}`,
    split,
    approach: slug,
    version: "1",
    mode,
    repeat,
    head: execFileSync("git", ["rev-parse", "HEAD"], {
      encoding: "utf8",
    }).trim(),
    result: resultPath,
    focals: arena.focals.length,
  };
  const record = (fields: object) =>
    Effect.runPromise(appendReceipt(slug, { ...receipt, ...fields }));
  await record({ at: startedAt, status: "started" });

  const program = Effect.gen(function* () {
    return repeat === undefined
      ? yield* runComparison(arena, mode, runId)
      : yield* sweep(arena, repeat).pipe(
          Effect.provide(arenaJudge(mode, slug, runId))
        );
  });
  const exit = await Effect.runPromiseExit(
    program.pipe(
      Effect.map((report) => {
        const output = `${JSON.stringify({ tier, split, mode, repeat, report }, null, 2)}\n`;
        writeFileSync(resultPath, output, { flag: "wx" });
        const failed = report.reduce((sum, arm) => sum + arm.failed, 0);
        return {
          status: failed ? "incomplete" : "completed",
          resultSha256: createHash("sha256").update(output).digest("hex"),
          failed,
          failedCalls: report.reduce((sum, arm) => sum + arm.failedCalls, 0),
          jevCalls: report.reduce((sum, arm) => sum + arm.jevCalls, 0),
        };
      })
    )
  );
  const spend = runSpend(slug, runId);
  if (exit._tag === "Failure") {
    const reason = Cause.pretty(exit.cause);
    await record({ at: await now(), status: "aborted", reason, spend });
    throw new Error(reason);
  }
  const completed = { at: await now(), ...exit.value, spend };
  await record(completed);
  process.stdout.write(`${JSON.stringify({ ...receipt, ...completed })}\n`);
}
