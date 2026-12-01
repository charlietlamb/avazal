import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url));

const PARTIAL_KIND_TABLE =
  /Partial<\s*Record<\s*(?:FieldKind|FieldType\["_tag"\]|TaskField\["type"\]\["_tag"\]|FieldValue\["_tag"\])/;
const KIND_SWITCH = /switch \((?:value\??|type|field\.type)\._tag\) \{/g;
const SCHEMA_TASKS = /from "(?:@avazal\/schema\/tasks\/tasks|\.\/tasks)"/;
const TEST_FILE = /\.test\.tsx?$/;

const sources = [
  ...new Bun.Glob("{apps,packages}/*/src/**/*.{ts,tsx}").scanSync({
    cwd: root,
  }),
]
  .filter((path) => !TEST_FILE.test(path))
  .map((path) => ({ path, text: readFileSync(`${root}/${path}`, "utf8") }))
  .filter(({ text }) => SCHEMA_TASKS.test(text));

const blockAt = (text: string, open: number) => {
  let depth = 0;
  for (let at = open; at < text.length; at++) {
    depth += Number(text[at] === "{") - Number(text[at] === "}");
    if (depth === 0) {
      return text.slice(open, at + 1);
    }
  }
  return text.slice(open);
};

describe("field kinds", () => {
  test("every field-kind table is total", () => {
    expect(
      sources
        .filter(({ text }) => PARTIAL_KIND_TABLE.test(text))
        .map(({ path }) => path)
    ).toEqual([]);
  });

  test("every switch on a field type or value ends in satisfies never", () => {
    expect(
      sources.flatMap(({ path, text }) =>
        [...text.matchAll(KIND_SWITCH)]
          .filter(
            (match) =>
              !blockAt(text, match.index + match[0].length - 1).includes(
                "satisfies never"
              )
          )
          .map(() => path)
      )
    ).toEqual([]);
  });
});
