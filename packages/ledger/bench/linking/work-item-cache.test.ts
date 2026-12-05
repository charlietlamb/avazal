import { expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect } from "effect";
import { LinkJudge } from "../../src/links/judge";
import { judgeInputHash } from "../../src/links/judge-cache";
import { workItemCacheJudge } from "./work-item-cache";
import { runWorkItemRescore } from "./work-item-rescore";

test("replays only the exact model and question shape, without writing cache misses", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ledger-work-item-cache-"));
  try {
    const path = join(dir, "synthetic.jsonl");
    await expect(
      runWorkItemRescore(["--corpus", "confirm-spent", "--cache-dir", dir])
    ).rejects.toThrow(`No Jev cache at ${path}. Cache-only replay needs`);
    const model = "jev-1.14.0";
    const state = { source: "thread" };
    const questions = [
      { name: "same", instructions: "Same work?", criteria: {} },
    ];
    const entry = JSON.stringify({
      key: judgeInputHash(model, state, questions),
      decision: {
        model,
        answers: { same: 0.89 },
        costUsd: 0,
        ms: 1,
        usage: { inputTokens: 2, outputTokens: 1 },
      },
    });
    writeFileSync(path, `${entry}\n`);
    const judge = workItemCacheJudge(path, model);
    const decide = (instructions: string) =>
      Effect.runPromise(
        Effect.gen(function* () {
          const cached = yield* LinkJudge;
          return yield* cached.decide(state, [
            { ...questions[0], name: "same", criteria: {}, instructions },
          ]);
        }).pipe(Effect.provide(judge))
      );
    await expect(decide("Same work?")).resolves.toMatchObject({
      cached: true,
      answers: { same: 0.89 },
    });
    await expect(decide("Different work?")).rejects.toThrow("Jev cache miss");
    expect(readFileSync(path, "utf8")).toBe(`${entry}\n`);
    expect(() => workItemCacheJudge(path, "jev-1.13.0")).toThrow(
      "No jev-1.13.0 answers"
    );
  } finally {
    rmSync(dir, { recursive: true });
  }
});
