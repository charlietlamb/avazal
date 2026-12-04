import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";

const BENCH = resolve(import.meta.dir, "..");
const ROOTS = [resolve(BENCH, "corpora"), resolve(BENCH, "../fixtures")];
const MODULES = [
  "corpus.ts",
  "truth.ts",
  "paired-suite.ts",
  "arena/tiers.ts",
  "arena/score.ts",
].map((file) => resolve(BENCH, file));
const CONFIG = resolve(BENCH, "results/frozen-confirm.json");

const GOLD_NAME = /confirm|holdout|held-out/u;
const LOCAL = /^[./]/u;
const transpiler = new Bun.Transpiler({ loader: "ts" });
const resolved = (from: string, spec: string) =>
  ["", ".ts", "/index.ts"]
    .map((suffix) => resolve(dirname(from), spec) + suffix)
    .find((path) => existsSync(path) && statSync(path).isFile());

const gold = (path: string) =>
  path !== CONFIG &&
  (MODULES.includes(path) ||
    ROOTS.some((root) => path.startsWith(`${root}/`)) ||
    GOLD_NAME.test(relative(BENCH, path)));

const FILE_ACCESS = new Set([
  "fs",
  "node:fs",
  "fs/promises",
  "node:fs/promises",
  "bun",
  "child_process",
  "node:child_process",
]);
const RAW_ACCESS =
  /\bBun\.(?:file|spawn|spawnSync|\$)|\brequire\s*\(|\bimport\s*\(\s*[^\s'"`]|\beval\s*\(|\bnew\s+Function\b|\bprocess\.binding\b/u;

export const directReads = (file: string) => {
  const source = readFileSync(file, "utf8");
  const blocked = transpiler
    .scanImports(source)
    .filter(({ path }) => FILE_ACCESS.has(path))
    .map(({ path }) => `${relative(BENCH, file)} imports ${path}`);
  return RAW_ACCESS.test(source)
    ? [...blocked, `${relative(BENCH, file)} reads files or code at runtime`]
    : blocked;
};

const approachEntries = (slug: string) =>
  slug === "baseline"
    ? [resolve(BENCH, "arena/baseline.ts")]
    : [
        ...new Bun.Glob(`approaches/${slug}/**/*.ts`).scanSync({
          cwd: BENCH,
          absolute: true,
        }),
      ].filter((file) => !file.endsWith(".test.ts"));

export const approachLeaks = (slug: string) => {
  const entries = approachEntries(slug);
  return [...goldReachable(entries), ...entries.flatMap(directReads)];
};

export const goldReachable = (entries: readonly string[]) => {
  const seen = new Set<string>();
  const hits: string[] = [];
  const visit = (path: string, via: readonly string[]) => {
    if (seen.has(path)) {
      return;
    }
    seen.add(path);
    if (gold(path)) {
      hits.push([...via, path].map((p) => relative(BENCH, p)).join(" -> "));
      return;
    }
    if (!path.endsWith(".ts")) {
      return;
    }
    for (const { path: spec } of transpiler.scanImports(
      readFileSync(path, "utf8")
    )) {
      const next = LOCAL.test(spec) ? resolved(path, spec) : undefined;
      if (next) {
        visit(next, [...via, path]);
      }
    }
  };
  for (const entry of entries) {
    visit(resolve(entry), []);
  }
  return hits;
};
