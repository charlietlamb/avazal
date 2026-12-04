import { expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect, Layer } from "effect";
import { LinkJudge } from "../../../src/links/judge";
import { runIdentity } from "./run-id";
import { ledgerJudge, ledgerSpend } from "./spend-ledger";

const priced = (costUsd: number) =>
  Layer.succeed(
    LinkJudge,
    LinkJudge.of({
      model: "priced",
      decide: () =>
        Effect.succeed({
          answers: {},
          model: "priced",
          ms: 0,
          costUsd,
          usage: { inputTokens: 0, outputTokens: 0 },
        }),
    })
  );

test("two runs started at the same clock get distinct ids, result files and spend tallies", async () => {
  const startedAt = "2026-12-04T23:00:00.000Z";
  const key = {
    run: "baseline.frozen",
    tier: "L1",
    mode: "dry",
    repeat: 1,
    startedAt,
  };
  const dev = runIdentity({ ...key, split: "dev" });
  const test = runIdentity({ ...key, split: "dev" });
  expect(dev.runId).not.toBe(test.runId);
  expect(dev.file).not.toBe(test.file);

  const path = join(mkdtempSync(join(tmpdir(), "ledger-")), "ledger.jsonl");
  const spend = (runId: string, costUsd: number, calls: number) =>
    Effect.runPromise(
      LinkJudge.pipe(
        Effect.flatMap((judge) =>
          Effect.forEach(Array.from({ length: calls }), () =>
            judge.decide({}, [])
          )
        ),
        Effect.provide(
          ledgerJudge(
            path,
            "baseline",
            runId,
            { slugUsd: 1, poolUsd: 1 },
            () => 0.01
          ).pipe(Layer.provide(priced(costUsd)))
        )
      )
    );
  await Promise.all([spend(dev.runId, 0.01, 2), spend(test.runId, 0.005, 3)]);
  const ledger = ledgerSpend(path);
  expect(ledger.run("baseline", dev.runId)).toMatchObject({ attempts: 2 });
  expect(ledger.run("baseline", dev.runId).usd).toBeCloseTo(0.02);
  expect(ledger.run("baseline", test.runId)).toMatchObject({ attempts: 3 });
  expect(ledger.run("baseline", test.runId).usd).toBeCloseTo(0.015);
});
