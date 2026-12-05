import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { appendFileSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect, Either } from "effect";
import { loadRun } from "./run-file";

const expected = { tier: "L1", split: "dev", focalIds: ["a", "b"] };
const decision = {
  level: "exact",
  target: "linear:X-1",
  relation: "implements",
  confidence: 1,
  evidence: [],
};
const row = (id: string, extra: object = {}) => ({
  id,
  decisions: [decision],
  failedCalls: 0,
  ms: 5,
  ...extra,
});

const written = (
  rows: readonly object[],
  receipt: object = { status: "completed", spend: { run: { usd: 0.25 } } }
) => {
  const dir = mkdtempSync(join(tmpdir(), "trail-run-"));
  const file = join(dir, "run.json");
  const text = `${JSON.stringify({ tier: "L1", split: "dev", mode: "live", rows })}\n`;
  writeFileSync(file, text);
  appendFileSync(
    join(dir, "receipts.jsonl"),
    `${JSON.stringify({
      runId: "r1",
      resultSha256: createHash("sha256").update(text).digest("hex"),
      ...receipt,
    })}\n`
  );
  return file;
};

const reason = (file: string) => {
  const result = Effect.runSync(Effect.either(loadRun(file, expected)));
  return Either.isLeft(result) ? result.left.reason : "accepted";
};

test("a complete run with a matching receipt loads with ledger spend", () => {
  const run = Effect.runSync(loadRun(written([row("a"), row("b")]), expected));
  expect(run.spendUsd).toBe(0.25);
  expect(run.decisionsOf("a")).toHaveLength(1);
});

test("failed, missing, unreceipted and malformed runs are rejected, not scored as abstentions", () => {
  expect(reason(written([row("a"), row("b", { failure: "budget" })]))).toBe(
    "1 failed rows"
  );
  expect(reason(written([row("a"), row("b", { failedCalls: 1 })]))).toBe(
    "1 failed rows"
  );
  expect(reason(written([row("a")]))).toBe(
    "1 focals missing, 0 unexpected, 0 duplicate rows"
  );
  expect(reason(written([row("a"), row("b"), row("z")]))).toBe(
    "0 focals missing, 1 unexpected, 0 duplicate rows"
  );
  expect(reason(written([row("a"), row("b", { failedCalls: -1 })]))).toBe(
    "malformed run file"
  );
  expect(reason(written([row("a"), row("b", { failedCalls: 0.5 })]))).toBe(
    "malformed run file"
  );
  expect(reason(written([row("a"), row("b")], { status: "incomplete" }))).toBe(
    "no completed receipt matches this file's hash"
  );
  expect(reason(written([{ id: "a" }]))).toBe("malformed run file");
});
