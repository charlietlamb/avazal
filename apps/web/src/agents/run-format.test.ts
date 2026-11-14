import { expect, test } from "bun:test";
import { isFilePath, modelLabel, usageLabel } from "@/agents/run-format";

test("model ids read like product names", () => {
  expect(modelLabel("claude-opus-5-5")).toBe("Claude Opus 5.5");
  expect(modelLabel("anthropic/claude-opus-5")).toBe("Claude Opus 5");
  expect(modelLabel("gpt-5.6-sol")).toBe("GPT 5.6 Sol");
});

test("usage shows cost then model, and skips what is unknown", () => {
  expect(usageLabel({ costUsd: 0.012, model: "claude-opus-5-5" })).toBe(
    "$0.01 · Claude Opus 5.5"
  );
  expect(usageLabel({ costUsd: 0.004, model: null })).toBe("<$0.01");
  expect(usageLabel({ costUsd: null, model: null })).toBe("");
});

test("only slash paths that end in an extension count as files", () => {
  expect(isFilePath("~/.capy/work/poem.py")).toBe(true);
  expect(isFilePath("apps/server/src/sync.ts")).toBe(true);
  expect(isFilePath("random.seed(42)")).toBe(false);
  expect(isFilePath("console.log")).toBe(false);
  expect(isFilePath("https://a.co/x.js")).toBe(false);
  expect(isFilePath("bun run test")).toBe(false);
});
