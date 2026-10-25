import { describe, expect, test } from "bun:test";
import {
  codeTone,
  highlightLines,
  loadHighlights,
  plainLines,
} from "@/chat/code-highlight";

const SOURCE = [
  "// Retry transient failures",
  'const charge = yield* Billing.charge("200 millis", 2)',
  "",
  "  return charge",
].join("\n");

describe("code highlighting", () => {
  test("maps highlighter scopes onto the code tokens", () => {
    expect(codeTone("var(--hls-keyword-declaration)")).toBe("keyword");
    expect(codeTone("var(--hls-function-method)")).toBe("function");
    expect(codeTone("var(--hls-type-builtin)")).toBe("type");
    expect(codeTone("var(--hls-string)")).toBe("string");
    expect(codeTone("var(--hls-number)")).toBe("number");
    expect(codeTone("var(--hls-comment-doc)")).toBe("comment");
    expect(codeTone("var(--hls-punctuation-bracket)")).toBe("plain");
    expect(codeTone(undefined)).toBe("plain");
  });

  test("colours TypeScript and keeps every character of every line", async () => {
    const lines = highlightLines(await loadHighlights(), SOURCE, "ts");
    expect(lines?.map((line) => line.map((run) => run.text).join(""))).toEqual(
      SOURCE.split("\n")
    );
    const tones = new Map(
      (lines ?? []).flat().map((run) => [run.text.trim(), run.tone])
    );
    expect(tones.get("// Retry transient failures")).toBe("comment");
    expect(tones.get("const")).toBe("keyword");
    expect(tones.get("Billing")).toBe("type");
    expect(lines?.[1]).toContainEqual({ text: "charge", tone: "function" });
    expect(tones.get('"200 millis"')).toBe("string");
    expect(tones.get("2")).toBe("number");
  });

  test("returns nothing for a language it does not know", async () => {
    expect(highlightLines(await loadHighlights(), "x", "klingon")).toBeNull();
  });

  test("plain lines keep the text as one plain run per line", () => {
    expect(plainLines("a\n\nb")).toEqual([
      [{ text: "a", tone: "plain" }],
      [{ text: "", tone: "plain" }],
      [{ text: "b", tone: "plain" }],
    ]);
  });
});
