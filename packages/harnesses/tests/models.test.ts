import { describe, expect, test } from "bun:test";
import { modelLabel, modelsOf, resolveModel } from "../src/schema/models";

describe("resolveModel", () => {
  test("a listed model runs as picked", () => {
    expect(resolveModel("claude", "claude-opus-5-5")).toEqual({
      id: "claude-opus-5-5",
    });
  });

  test("no pick runs on the agent's default", () => {
    expect(resolveModel("codex", undefined)).toEqual({ id: "gpt-6.2-sol" });
    expect(resolveModel("claude", null)).toEqual({ id: "claude-sonnet-5-5" });
  });

  test("a removed or unknown model falls back to the default and says so", () => {
    expect(resolveModel("claude", "claude-opus-4-1")).toEqual({
      id: "claude-sonnet-5-5",
      fallbackFrom: "claude-opus-4-1",
    });
  });

  test("agents without a model choice record no model", () => {
    expect(resolveModel("cursor", "claude-opus-5-5")).toBeNull();
    expect(resolveModel("devin", undefined)).toBeNull();
    expect(modelsOf("devin")).toEqual([]);
  });
});

describe("modelLabel", () => {
  test("names listed models and shows unknown ids as they are", () => {
    expect(modelLabel("codex", "gpt-6.2-astra")).toBe("GPT-6.2 Astra");
    expect(modelLabel("claude", "claude-opus-4-1")).toBe("claude-opus-4-1");
  });
});
