import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect } from "effect";
import { openingsOf } from "./jev";
import { ledgerSpend, openLedger } from "./spend-ledger";

const RACE = join(import.meta.dir, "spend-ledger.race.ts");
const ledgerIn = () =>
  join(mkdtempSync(join(tmpdir(), "ledger-")), "ledger.jsonl");

test("concurrent processes share one cap, every attempt is recorded and each run gets its own tally", async () => {
  const path = ledgerIn();
  await Effect.runPromise(
    openLedger(path, () => [{ source: "seed", slug: "judge", usd: 1 / 16 }])
  );
  const runs = ["a", "b", "c", "d"];
  const exits = await Promise.all(
    runs.map(
      (run) =>
        Bun.spawn(["bun", RACE, path, "judge", "20", run], {
          stdout: "ignore",
          stderr: "inherit",
        }).exited
    )
  );
  expect(exits).toEqual([0, 0, 0, 0]);
  const spend = ledgerSpend(path);
  const slug = spend.slug("judge");
  expect(slug.usd).toBe(0.25);
  expect(slug.attempts).toBe(12);
  expect(slug.failed).toBeGreaterThan(0);
  const perRun = runs.map((run) => spend.run("judge", run));
  expect(perRun.reduce((sum, { attempts }) => sum + attempts, 0)).toBe(12);
  expect(perRun.reduce((sum, { failed }) => sum + failed, 0)).toBe(slug.failed);
  expect(perRun.reduce((sum, { usd }) => sum + usd, 0)).toBeCloseTo(
    slug.usd - 1 / 16
  );
  const entries = readFileSync(path, "utf8").split("\n").filter(Boolean);
  expect(entries.filter((line) => line.includes('"reserved"'))).toHaveLength(
    12
  );
});

test("each opening source is booked once, and later sources are added to a non-empty ledger", async () => {
  const path = ledgerIn();
  await Effect.runPromise(
    openLedger(path, () => [{ source: "a", slug: "judge", usd: 0.4 }])
  );
  await Effect.runPromise(
    openLedger(path, () => [
      { source: "a", slug: "judge", usd: 9 },
      { source: "b", slug: "judge", usd: 0.1 },
    ])
  );
  expect(ledgerSpend(path).slug("judge").usd).toBeCloseTo(0.5);
});

test("every repeat cache of a slug opens with its own spend", async () => {
  const dir = mkdtempSync(join(tmpdir(), "cache-"));
  const call = (costUsd: number) =>
    `${JSON.stringify({ key: `k${costUsd}`, decision: { costUsd, model: "m", ms: 1, answers: {} } })}\n`;
  writeFileSync(join(dir, "arena-judge.jsonl"), call(0.125));
  writeFileSync(join(dir, "arena-judge.r2.jsonl"), call(0.25));
  const openings = openingsOf(dir, []);
  expect(openings.map(({ source }) => source).sort()).toEqual([
    "arena-judge.jsonl",
    "arena-judge.r2.jsonl",
  ]);
  const path = ledgerIn();
  await Effect.runPromise(openLedger(path, () => openings));
  expect(ledgerSpend(path).slug("judge").usd).toBeCloseTo(0.375);
});
