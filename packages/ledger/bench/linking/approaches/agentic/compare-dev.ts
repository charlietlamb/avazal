import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { Clock, Effect, Schema } from "effect";
import {
  appendReceipt,
  approachCapUsd,
  arenaJudge,
  cacheFile,
  type JevMode,
  jevMode,
  spendOf,
} from "../../arena/jev";
import { type Arena, arenaTier } from "../../arena/tiers";
import { compare } from "./comparison";
import { comparisonReport } from "./report";
import { sweep } from "./sweep";

const slug = "agentic";

export const runComparison = (arena: Arena, mode: JevMode) =>
  compare(arena).pipe(
    Effect.provide(arenaJudge(mode, slug)),
    Effect.map((paired) => comparisonReport(arena, paired))
  );

if (import.meta.main) {
  const tier = Schema.decodeUnknownSync(Schema.Literal("L1", "L2", "L3"))(
    process.argv[2]
  );
  const resultPath = Schema.decodeUnknownSync(Schema.String)(process.argv[3]);
  const [repeatArg] = process.argv
    .filter((arg) => arg.startsWith("--sweep-repeat="))
    .map((arg) => arg.slice("--sweep-repeat=".length));
  const repeat =
    repeatArg === undefined
      ? undefined
      : Schema.decodeUnknownSync(Schema.Literal("0", "1", "2"))(repeatArg);
  const split = "dev";
  const arena = await arenaTier(tier, split);
  const mode = await Effect.runPromise(jevMode(process.argv.includes("--dry")));
  const before = spendOf(cacheFile(slug));
  const report =
    repeat === undefined
      ? await Effect.runPromise(runComparison(arena, mode))
      : await Effect.runPromise(
          sweep(arena, Number(repeat)).pipe(
            Effect.provide(arenaJudge(mode, slug))
          )
        );
  const after = spendOf(cacheFile(slug));
  const output = `${JSON.stringify({ tier, split, mode, repeat, report }, null, 2)}\n`;
  writeFileSync(resultPath, output);
  const receipt = {
    at: new Date(
      await Effect.runPromise(Clock.currentTimeMillis)
    ).toISOString(),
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
    resultSha256: createHash("sha256").update(output).digest("hex"),
    focals: arena.focals.length,
    failed: report.reduce((sum, arm) => sum + arm.failed, 0),
    jevCalls: report.reduce((sum, arm) => sum + arm.jevCalls, 0),
    spend: {
      capUsd: approachCapUsd(slug),
      approachUsd: after.usd,
      freshUsd: after.usd - before.usd,
      freshCalls: after.calls - before.calls,
    },
  };
  await Effect.runPromise(appendReceipt(receipt));
  process.stdout.write(`${JSON.stringify(receipt)}\n`);
}
