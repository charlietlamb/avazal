import { readFileSync, realpathSync } from "node:fs";
import { dirname, isAbsolute, relative, resolve } from "node:path";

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
const INSTALLED = "/node_modules/";
export const CODE = /\.[cm]?[jt]sx?$/u;
const scanners = {
  ts: new Bun.Transpiler({ loader: "ts" }),
  tsx: new Bun.Transpiler({ loader: "tsx" }),
};
const imports = (path: string, source: string) =>
  scanners[path.endsWith("x") ? "tsx" : "ts"].scanImports(source);
const resolved = (from: string, spec: string) => {
  try {
    const found = Bun.resolveSync(spec, dirname(from));
    return found.includes(INSTALLED) ? realpathSync(found) : found;
  } catch {
    return;
  }
};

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
  "module",
  "node:module",
  "vm",
  "node:vm",
  "worker_threads",
  "node:worker_threads",
]);
const RAW_ACCESS =
  /\bBun\.(?:file|spawn|spawnSync|\$|write|mmap|Glob|plugin|build)|\bnew\s+Worker\b|\bimport\.meta\.require\b|\brequire\s*\(|\bimport\s*\(\s*[^\s'"`]|\beval\s*\(|\bnew\s+Function\b|\bprocess\.binding\b/u;

export const directReads = (file: string) => {
  const source = readFileSync(file, "utf8");
  const blocked = imports(file, source)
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

export const importGraph = (entries: readonly string[]) => {
  const seen = new Set<string>();
  const files: string[] = [];
  const hits: string[] = [];
  const unresolved: string[] = [];
  const visit = (path: string, via: readonly string[]) => {
    if (seen.has(path)) {
      return;
    }
    seen.add(path);
    if (gold(path)) {
      hits.push([...via, path].map((p) => relative(BENCH, p)).join(" -> "));
      return;
    }
    files.push(path);
    if (!CODE.test(path)) {
      return;
    }
    for (const { path: spec } of imports(path, readFileSync(path, "utf8"))) {
      const next = resolved(path, spec);
      if (next === undefined) {
        unresolved.push(`${relative(BENCH, path)} imports ${spec}`);
      } else if (isAbsolute(next) && !next.includes(INSTALLED)) {
        visit(next, [...via, path]);
      }
    }
  };
  for (const entry of entries) {
    visit(resolve(entry), []);
  }
  return { files, hits, unresolved };
};

export const goldReachable = (entries: readonly string[]) =>
  importGraph(entries).hits;
