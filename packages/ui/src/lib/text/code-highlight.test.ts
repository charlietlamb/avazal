import { describe, expect, test } from "bun:test";
import {
  highlightCode,
  loadHighlighter,
  plainLines,
} from "@avazal/ui/lib/text/code-highlight";
import {
  codeTone,
  scopedLines,
  scopeOf,
} from "@avazal/ui/lib/text/code-scopes";

const SOURCE = [
  "// Retry transient failures",
  'const charge = yield* Billing.charge("200 millis", 2)',
  "",
  "  return charge",
].join("\n");

const PYTHON = [
  "import os",
  "",
  "def read_config(path):",
  '    """Load the config file."""',
  "    with open(path) as handle:",
  "        return handle.read()",
].join("\n");

const PROSE = [
  "Quick call on your Dec 3 $370 question: the attach preview is accurate, but the attach itself is wrong. A revert-trial attach deletes the scheduled Pro → Growth switch and keeps Pro's Dec 3 end date, so Pro returns Nov 20 and then just ends on Dec 3, leaving only Credits Add-on ($370).",
  "",
  "Two options:",
  "(a) Attach keeps the scheduled switch, so Pro comes back Nov 20 and switches to Growth on Dec 3 as planned",
  "(b) Attach refuses a revert trial over a plan with a scheduled change, like set_plans does today",
  "",
  "Leaning (a). Any objection?",
].join("\n");

const UNLABELLED = [
  "SELECT id, email FROM users WHERE created_at > now() - interval '1 day' ORDER BY id;",
  "name: lint\non:\n  push:\n    branches: [main]\njobs:\n  check:\n    runs-on: ubuntu-latest",
  '{\n  "name": "avazal",\n  "version": 1,\n  "private": true\n}',
  '#!/usr/bin/env bash\nset -euo pipefail\nfor f in *.log; do\n  echo "$f"\ndone',
];

const toneOf = (lines: ReturnType<typeof highlightCode>, text: string) =>
  lines.flat().find((run) => run.text.trim() === text)?.tone;

describe("code highlighting", () => {
  test("maps highlighter scopes onto the code tokens", () => {
    expect(codeTone(scopeOf("hljs-keyword"))).toBe("keyword");
    expect(codeTone(scopeOf("hljs-title function_"))).toBe("function");
    expect(codeTone(scopeOf("hljs-title class_"))).toBe("type");
    expect(codeTone(scopeOf("hljs-built_in"))).toBe("type");
    expect(codeTone(scopeOf("hljs-attr"))).toBe("keyword");
    expect(codeTone(scopeOf("hljs-string"))).toBe("string");
    expect(codeTone(scopeOf("hljs-number"))).toBe("number");
    expect(codeTone(scopeOf("hljs-comment"))).toBe("comment");
    expect(codeTone(scopeOf("hljs-subst"))).toBe("plain");
    expect(codeTone(scopeOf("hljs-punctuation"))).toBeUndefined();
  });

  test("keeps nested scopes, escaped text and line breaks", () => {
    expect(
      scopedLines(
        '<span class="hljs-string">&quot;a <span class="hljs-subst">#{b}</span>\nc&amp;d&quot;</span>'
      )
    ).toEqual([
      [
        { text: '"a ', tone: "string" },
        { text: "#{b}", tone: "plain" },
      ],
      [{ text: 'c&d"', tone: "string" }],
    ]);
  });

  test("colours TypeScript and keeps every character of every line", async () => {
    const lines = highlightCode(await loadHighlighter(), SOURCE, "ts");
    expect(lines.map((line) => line.map((run) => run.text).join(""))).toEqual(
      SOURCE.split("\n")
    );
    expect(toneOf(lines, "// Retry transient failures")).toBe("comment");
    expect(toneOf(lines, "const")).toBe("keyword");
    expect(toneOf(lines, "Billing")).toBe("type");
    expect(lines[1]).toContainEqual({ text: "charge", tone: "function" });
    expect(toneOf(lines, '"200 millis"')).toBe("string");
    expect(toneOf(lines, "2")).toBe("number");
  });

  test("detects the language when none is given", async () => {
    const lines = highlightCode(await loadHighlighter(), PYTHON, null);
    expect(toneOf(lines, "def")).toBe("keyword");
    expect(toneOf(lines, '"""Load the config file."""')).toBe("string");
  });

  test("detects the language when the named one is unknown", async () => {
    const lines = highlightCode(await loadHighlighter(), SOURCE, "klingon");
    expect(toneOf(lines, "const")).toBe("keyword");
  });

  test("leaves prose and explicit plain text uncoloured", async () => {
    const highlighter = await loadHighlighter();
    const prose = "Deploy finished, the queue is draining now";
    expect(highlightCode(highlighter, prose, null)).toEqual(plainLines(prose));
    expect(
      highlightCode(highlighter, SOURCE, "text")
        .flat()
        .every((run) => run.tone === "plain")
    ).toBe(true);
  });

  test("leaves an unlabelled block of prose uncoloured", async () => {
    expect(highlightCode(await loadHighlighter(), PROSE, null)).toEqual(
      plainLines(PROSE)
    );
  });

  test("still colours unlabelled code", async () => {
    const highlighter = await loadHighlighter();
    for (const source of UNLABELLED) {
      expect(
        highlightCode(highlighter, source, null)
          .flat()
          .some((run) => run.tone !== "plain")
      ).toBe(true);
    }
  });

  test("returns the same lines for the same code without re-highlighting", async () => {
    const highlighter = await loadHighlighter();
    const first = highlightCode(highlighter, PYTHON, null);
    expect(highlightCode(highlighter, PYTHON, null)).toBe(first);
    expect(highlightCode(highlighter, PYTHON, "python")).not.toBe(first);
  });

  test("plain lines keep the text as one plain run per line", () => {
    expect(plainLines("a\n\nb")).toEqual([
      [{ text: "a", tone: "plain" }],
      [{ text: "", tone: "plain" }],
      [{ text: "b", tone: "plain" }],
    ]);
  });
});
