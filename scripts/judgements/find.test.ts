import { describe, expect, test } from "bun:test";
import { findHeuristics } from "./find";

const DOLLAR = "$";

const lines = (source: string) =>
  findHeuristics("x.ts", source).map(({ line }) => line);

describe("findHeuristics", () => {
  test("finds window constants, make_interval and regexes", () => {
    const source = [
      "const ANSWER_WINDOW_SECONDS = 600;",
      "const ASK_WINDOW_MS = 1;",
      `const q = sql\`a > make_interval(secs => ${DOLLAR}{ANSWER_WINDOW_SECONDS})\`;`,
      "const THANKS = /thanks/i;",
      'const built = new RegExp("x");',
    ].join("\n");
    expect(lines(source)).toEqual([1, 2, 3, 4, 5]);
  });

  test("ignores plain constants and text that mentions them", () => {
    const source = [
      "const LIMIT = 10;",
      'const label = "make_interval";',
      "const ok = isWindow(1);",
    ].join("\n");
    expect(lines(source)).toEqual([]);
  });
});
