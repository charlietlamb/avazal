import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "bun";

const OUTPUT = join(
  import.meta.dir,
  "../..",
  process.env.PERF_BUILD ?? ".output"
);
const ASSETS = join(OUTPUT, "public/assets");
const ROUTES = (process.env.PERF_ROUTES ?? "chat-screen").split(",");
const STATIC_IMPORT = /\bimport\s*(?:[^"();]*?from\s*)?"\.\/([\w.-]+\.js)"/g;
const ENTRY = /assets\/(index-[\w-]+\.js)/;

const chunks = readdirSync(ASSETS).filter((name) => name.endsWith(".js"));
const source = (name: string) => readFileSync(join(ASSETS, name));

const closure = (root: string) => {
  const seen = new Set<string>();
  const visit = (name: string) => {
    if (seen.has(name)) {
      return;
    }
    seen.add(name);
    for (const match of source(name).toString().matchAll(STATIC_IMPORT)) {
      visit(match[1] ?? "");
    }
  };
  visit(root);
  return [...seen];
};

const entryChunk = () => {
  const server = readdirSync(join(OUTPUT, "server"), { recursive: true })
    .map(String)
    .filter((name) => name.endsWith(".mjs"));
  for (const name of server) {
    const match = readFileSync(join(OUTPUT, "server", name), "utf8").match(
      ENTRY
    );
    if (match?.[1] !== undefined) {
      return match[1];
    }
  }
  throw new Error("no client entry referenced by the server build");
};

const kb = (bytes: number) => (bytes / 1024).toFixed(0);

const report = (label: string, names: readonly string[]) => {
  const raw = names.reduce((total, name) => total + source(name).length, 0);
  const gzip = names.reduce(
    (total, name) => total + gzipSync(source(name)).length,
    0
  );
  console.log(`| ${label} | ${names.length} | ${kb(raw)} | ${kb(gzip)} |`);
};

const entry = entryChunk();
console.log("| closure | chunks | minified kB | gzip kB |");
console.log("|---|---|---|---|");
report(`entry chunk ${entry}`, [entry]);
const entryClosure = closure(entry);
report("entry static imports", entryClosure);
for (const route of ROUTES) {
  const chunk = chunks.find((name) => name.startsWith(`${route}-`));
  if (chunk === undefined) {
    throw new Error(`no chunk for ${route}`);
  }
  const routeClosure = closure(chunk);
  report(`${route} static imports`, routeClosure);
  report(`entry + ${route}`, [...new Set([...entryClosure, ...routeClosure])]);
}
report("all client JS", chunks);
