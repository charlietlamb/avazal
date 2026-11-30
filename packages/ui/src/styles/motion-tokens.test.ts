import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Glob } from "bun";

const ROOT = join(import.meta.dir, "../../../..");
const SOURCES = ["apps/web/src", "packages/ui/src"];

const LAYOUT_CURVE = /--ease-layout:\s*linear\(([^)]+)\)/;

const ALLOWED: Readonly<Record<string, string>> = {
  "packages/ui/src/styles/theme.css": "the motion token file",
};

const EVERYWHERE = [
  {
    rule: "raw Tailwind duration or delay",
    pattern: /\b(?:duration|delay)-(?!0\b)\d+\b/,
  },
  {
    rule: "arbitrary duration, delay or easing",
    pattern: /\b(?:duration|delay|ease)-\[/,
  },
  {
    rule: "raw time in an arbitrary property",
    pattern: /\[--[\w-]+:[\d.]+m?s\]/,
  },
  { rule: "raw cubic-bezier", pattern: /cubic-bezier\(/ },
];

const CSS_ONLY = [
  { rule: "raw time in CSS", pattern: /(?<![\w.-])\d*\.?\d+m?s\b/ },
];

const SCRIPT_ONLY = [
  {
    rule: "raw time in an inline transition or animation",
    pattern: /\b(?:transition|animation)\w*:\s*["'`][^"'`]*\d+m?s\b/,
  },
  { rule: "raw WAAPI easing", pattern: /\beasing:\s*["'`]/ },
];

const withoutComments = (source: string) =>
  source.replace(/\/\*[\s\S]*?\*\//g, (comment) =>
    comment.replace(/[^\n]/g, " ")
  );

const violations = () =>
  SOURCES.flatMap((dir) =>
    Array.from(
      new Glob("**/*.{ts,tsx,css}").scanSync({ cwd: join(ROOT, dir) }),
      (file) => join(dir, file)
    )
  )
    .filter((path) => !(path.includes(".test.") || path in ALLOWED))
    .flatMap((path) => {
      const rules = [
        ...EVERYWHERE,
        ...(path.endsWith(".css") ? CSS_ONLY : SCRIPT_ONLY),
      ];
      return withoutComments(readFileSync(join(ROOT, path), "utf8"))
        .split("\n")
        .flatMap((line, index) =>
          rules
            .filter(({ pattern }) => pattern.test(line))
            .map(({ rule }) => `${path}:${index + 1} ${rule}`)
        );
    });

test("durations and curves come from the motion tokens in theme.css", () => {
  expect(violations()).toEqual([]);
});

test("planes spring on a curve that never overshoots and close faster than they open", () => {
  const theme = readFileSync(
    join(ROOT, "packages/ui/src/styles/theme.css"),
    "utf8"
  );
  const curve = LAYOUT_CURVE.exec(theme)?.[1] ?? "";
  const points = curve.split(",").map((point) => Number.parseFloat(point));
  expect(points.at(0)).toBe(0);
  expect(points.at(-1)).toBe(1);
  expect(points.every((at, index) => at >= (points[index - 1] ?? 0))).toBe(
    true
  );
  expect(Math.max(...points)).toBe(1);
  const duration = (name: string) =>
    Number(
      new RegExp(`--transition-duration-layout-${name}:\\s*(\\d+)ms`).exec(
        theme
      )?.[1]
    );
  expect(duration("close")).toBeLessThan(duration("open"));
  expect(duration("open")).toBeLessThanOrEqual(300);
});

test("the guard catches raw motion values", () => {
  const caught = (line: string, rules = EVERYWHERE) =>
    rules.some(({ pattern }) => pattern.test(line));
  expect(caught("transition-opacity duration-150")).toBe(true);
  expect(caught("ease-[cubic-bezier(0.32,0.72,0,1)]")).toBe(true);
  expect(caught("[--send-grace:4s]")).toBe(true);
  expect(caught("animation: fade 200ms ease;", CSS_ONLY)).toBe(true);
  expect(caught('transition: "opacity 700ms ease-out"', SCRIPT_ONLY)).toBe(
    true
  );
  expect(caught("duration-enter data-instant:duration-0 h-[90svh]")).toBe(
    false
  );
  expect(caught("width: calc(100% - 1.5px);", CSS_ONLY)).toBe(false);
});
