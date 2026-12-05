import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { ALLOWLIST, devRefusals, PACKAGE } from "./dev-guard";

const control = (files: Record<string, string>) => {
  const dir = mkdtempSync(join(tmpdir(), "dev-guard-"));
  for (const [name, source] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), source);
  }
  return dir;
};
const refusalsOf = (files: Record<string, string>) =>
  devRefusals([join(control(files), "entry.ts")]);
const INERT = "export const inert = 1;\n";
const RESTRICTED = expect.stringContaining("reaches a restricted input: ");
const ACCESS = expect.stringContaining("unreviewed file access: ");

test("the guard passes the 18 allowlisted dev-only test files", () => {
  expect(ALLOWLIST).toHaveLength(18);
  expect(devRefusals()).toEqual([]);
});

test("the guard passes a control that only imports a plain module", () => {
  expect(
    refusalsOf({ "entry.ts": 'import "./plain";\n', "plain.ts": INERT })
  ).toEqual([]);
});

test("the guard refuses a literal import of a restricted name", () => {
  expect(
    refusalsOf({ "entry.ts": 'import "./holdout";\n', "holdout.ts": INERT })
  ).toEqual([RESTRICTED]);
});

test("the guard refuses a computed import", () => {
  expect(
    refusalsOf({
      "entry.ts":
        'const name = ["..", "corpus"].join("/");\nexport const load = () => import(name);\n',
    })
  ).toEqual([ACCESS]);
});

test("the guard refuses a Bun.file read", () => {
  expect(
    refusalsOf({
      "entry.ts": "export const read = (p: string) => Bun.file(p).text();\n",
    })
  ).toEqual([ACCESS]);
});

test("the guard refuses a Bun.spawn", () => {
  expect(
    refusalsOf({
      "entry.ts": 'export const run = () => Bun.spawn(["bun", "child.ts"]);\n',
    })
  ).toEqual([ACCESS]);
});

test("the guard refuses a specifier it cannot resolve", () => {
  expect(refusalsOf({ "entry.ts": 'import "./missing";\n' })).toEqual([
    expect.stringContaining("unresolved import: "),
  ]);
  expect(refusalsOf({ "entry.ts": 'import "@control/absent";\n' })).toEqual([
    expect.stringContaining("unresolved import: "),
  ]);
});

test("the guard walks a workspace package and refuses its restricted re-export", () => {
  const dir = control({
    "entry.ts": 'import "@control/data";\n',
    "data/package.json": '{ "name": "@control/data", "main": "index.ts" }\n',
    "data/index.ts": 'export * from "./holdout";\n',
    "data/holdout.ts": INERT,
    "node_modules/@control/.keep": "",
  });
  symlinkSync(join(dir, "data"), join(dir, "node_modules/@control/data"));
  expect(devRefusals([join(dir, "entry.ts")])).toEqual([RESTRICTED]);
});

test("the guard refuses an import of a data file that is not reviewed", () => {
  expect(
    refusalsOf({ "entry.ts": 'import "./rows.json";\n', "rows.json": "[]\n" })
  ).toEqual([expect.stringContaining("unreviewed data import: ")]);
});

test("a reviewed file is refused once its content changes, and its children are walked", () => {
  const dir = control({
    "entry.ts": 'export const run = () => Bun.spawn(["bun", "child.ts"]);\n',
    "child.ts": 'import "./holdout";\n',
    "holdout.ts": INERT,
  });
  const entry = join(dir, "entry.ts");
  const review = (sha256: string, children: readonly string[]) => ({
    [relative(PACKAGE, entry)]: { children, reads: "nothing", sha256 },
  });
  const [changed = ""] = devRefusals([entry], review("stale", []));
  expect(changed).toStartWith("changed since its file access was reviewed: ");
  const current = changed.split(" ").at(-1) ?? "";
  expect(devRefusals([entry], review(current, []))).toEqual([]);
  expect(
    devRefusals(
      [entry],
      review(current, [relative(PACKAGE, join(dir, "child.ts"))])
    )
  ).toEqual([RESTRICTED]);
});
