import { describe, expect, test } from "bun:test";
import { findComments } from "./find";

const DOLLAR = "$";

const texts = (path: string, source: string) =>
  findComments(path, source).map((comment) => comment.text);

describe("findComments", () => {
  test("finds line, block and JSX comments", () => {
    const source = [
      "// line",
      "const a = 1; /* trailing */",
      "/** doc */",
      "export const View = () => (",
      "  <div>",
      "    {/* jsx */}",
      "  </div>",
      ");",
    ].join("\n");
    expect(texts("view.tsx", source)).toEqual([
      "// line",
      "/* trailing */",
      "/** doc */",
      "/* jsx */",
    ]);
  });

  test("ignores comment-like text inside literals and JSX text", () => {
    const source = [
      `const url = \`https://${DOLLAR}{host}/path\`;`,
      'const quoted = "// not a comment";',
      "const pattern = /\\/\\/x/;",
      "export const Link = () => <a href={url}>// text</a>;",
    ].join("\n");
    expect(texts("link.tsx", source)).toEqual([]);
  });

  test("allows lint and type pragmas", () => {
    const source = [
      '/// <reference types="vite/client" />',
      "// biome-ignore lint/a11y: reason",
      "// @ts-expect-error reason",
      "const b = 2;",
    ].join("\n");
    expect(texts("pragmas.ts", source)).toEqual([]);
  });

  test("reports the line of each comment", () => {
    expect(findComments("x.ts", "const a = 1;\n\n// here\n")).toEqual([
      { line: 3, text: "// here" },
    ]);
  });

  test("allows licence notices", () => {
    expect(
      texts(
        "theme.css",
        "/* Colours based on Nord, MIT licence. Copyright (c) 2016 Sven Greb. */\n:root {}"
      )
    ).toEqual([]);
  });

  test("finds CSS comments", () => {
    expect(texts("theme.css", ":root {\n  /* tokens */\n  --a: 1;\n}")).toEqual(
      ["/* tokens */"]
    );
  });
});
