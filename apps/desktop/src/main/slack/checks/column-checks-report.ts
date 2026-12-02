import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Effect, Schema } from "effect";

const ColumnCheckStep = Schema.Struct({
  check: Schema.Union(
    Schema.Literal(1, 2, 3, 4, 5, 6),
    Schema.Literal("setup", "cleanup")
  ),
  method: Schema.String,
  args: Schema.Array(Schema.String),
  ok: Schema.Boolean,
  error: Schema.optional(Schema.String),
  observed: Schema.optional(
    Schema.Record({ key: Schema.String, value: Schema.Unknown })
  ),
});
export type ColumnCheckStep = typeof ColumnCheckStep.Type;

const ColumnChecksReport = Schema.Struct({
  appVersion: Schema.String,
  at: Schema.String,
  listId: Schema.String,
  session: Schema.Boolean,
  steps: Schema.Array(ColumnCheckStep),
  notRun: Schema.Array(
    Schema.Struct({
      check: Schema.Literal(4, 6),
      method: Schema.String,
      token: Schema.Literal("oauth"),
      reason: Schema.String,
    })
  ),
  left: Schema.NullOr(
    Schema.Array(Schema.Struct({ type: Schema.String, key: Schema.String }))
  ),
});
export type ColumnChecksReport = typeof ColumnChecksReport.Type;

export const saveColumnChecks = (dir: string, report: ColumnChecksReport) => {
  const file = join(dir, `slack-column-checks-${report.at.slice(0, 10)}.json`);
  return Schema.encode(Schema.parseJson(ColumnChecksReport, { space: 2 }))(
    report
  ).pipe(
    Effect.flatMap((json) =>
      Effect.tryPromise(async () => {
        await mkdir(dir, { recursive: true });
        await writeFile(file, json);
      })
    ),
    Effect.as(file)
  );
};
