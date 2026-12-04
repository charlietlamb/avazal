import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect } from "effect";
import { ledgerSpend, openLedger } from "./spend-ledger";

const RACE = join(import.meta.dir, "spend-ledger.race.ts");

test("concurrent processes share one cap and every attempt, failed or not, is recorded", async () => {
  const path = join(mkdtempSync(join(tmpdir(), "ledger-")), "ledger.jsonl");
  await Effect.runPromise(
    openLedger(path, () => [{ slug: "judge", usd: 1 / 16 }])
  );
  const runs = Array.from(
    { length: 4 },
    () =>
      Bun.spawn(["bun", RACE, path, "judge", "20"], {
        stdout: "ignore",
        stderr: "inherit",
      }).exited
  );
  expect(await Promise.all(runs)).toEqual([0, 0, 0, 0]);
  const spend = ledgerSpend(path);
  expect(spend.slugUsd("judge")).toBe(0.25);
  expect(spend.attempts("judge")).toBe(12);
  expect(spend.failed("judge")).toBeGreaterThan(0);
  const entries = readFileSync(path, "utf8").split("\n").filter(Boolean);
  expect(entries.filter((line) => line.includes('"reserved"'))).toHaveLength(
    12
  );
});

test("the opening balance is written once and later opens leave it alone", async () => {
  const path = join(mkdtempSync(join(tmpdir(), "ledger-")), "ledger.jsonl");
  await Effect.runPromise(
    openLedger(path, () => [{ slug: "judge", usd: 0.4 }])
  );
  await Effect.runPromise(openLedger(path, () => [{ slug: "judge", usd: 9 }]));
  expect(ledgerSpend(path).slugUsd("judge")).toBeCloseTo(0.4);
});
