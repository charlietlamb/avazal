import { readFileSync } from "node:fs";
import { Schema } from "effect";
import { LinkDecision } from "../../arena/contract";
import { RELEASE } from "./release";
import { scoreRun } from "./score";
import { v2Arena } from "./tier";

const RunFile = Schema.Struct({
  approach: Schema.String,
  tier: Schema.Literal("V2"),
  split: Schema.Literal("dev", "test"),
  rows: Schema.Array(
    Schema.Struct({
      id: Schema.String,
      decisions: Schema.Array(LinkDecision),
      costUsd: Schema.Number,
      ms: Schema.Number,
      failure: Schema.optional(Schema.String),
      failedCalls: Schema.optional(Schema.NonNegativeInt),
    })
  ),
});

const path = process.argv[2];
if (!path) {
  throw new Error(
    "usage: bun bench/linking/corpora/v2/report.ts <arena-run.json>"
  );
}
const run = Schema.decodeUnknownSync(Schema.parseJson(RunFile))(
  readFileSync(path, "utf8")
);
process.stdout.write(
  `${JSON.stringify(
    {
      release: RELEASE.version,
      approach: run.approach,
      split: run.split,
      ...scoreRun(v2Arena(run.split), run.rows),
    },
    null,
    1
  )}\n`
);
