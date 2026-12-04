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
