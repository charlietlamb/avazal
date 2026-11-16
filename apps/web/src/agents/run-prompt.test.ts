import { describe, expect, test } from "bun:test";
import { runPrompt } from "@/agents/run-prompt";

describe("runPrompt", () => {
  test.each([
    ["build this", "", "build this"],
    ["", " x.com/polar ", "x.com/polar"],
    [
      "build this",
      "line one\nline two",
      "build this\n\n> line one\n> line two",
    ],
    [" ", " ", ""],
  ] as const)("%p with %p", (instruction, quote, expected) => {
    expect(runPrompt(instruction, quote)).toBe(expected);
  });
});
