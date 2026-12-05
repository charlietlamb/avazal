import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { findComments } from "./find";

const root = fileURLToPath(new URL("../..", import.meta.url));
const baselinePath = `${root}scripts/comments/baseline.json`;

const SOURCE = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs|css)$/;
const VENDORED = [
  /(^|\/)node_modules\//,
  /^\.agents\//,
  /^context\//,
  /\.d\.ts$/,
  /routeTree\.gen\.ts$/,
  /^packages\/ui\/src\/components\/(ui|blocks)\//,
  /^packages\/ui\/src\/hooks\//,
  /^packages\/db\/drizzle\/meta\//,
  /^apps\/web\/e2e\/ledger\/paper\//,
];

type Counts = Record<string, number>;

const trackedFiles = () =>
  Bun.spawnSync(["git", "ls-files"], { cwd: root })
    .stdout.toString()
    .split("\n")
    .filter(
      (path) =>
        SOURCE.test(path) &&
        !VENDORED.some((pattern) => pattern.test(path)) &&
        existsSync(`${root}${path}`)
    );

const countComments = () => {
  const counts: Counts = {};
  for (const path of trackedFiles()) {
    const found = findComments(path, readFileSync(`${root}${path}`, "utf8"));
    if (found.length > 0) {
      counts[path] = found.length;
    }
  }
  return counts;
};

const readBaseline = (): Counts =>
  existsSync(baselinePath)
    ? JSON.parse(readFileSync(baselinePath, "utf8"))
    : {};

const tighten = (baseline: Counts, current: Counts) =>
  Object.fromEntries(
    Object.entries(baseline)
      .map(([path, allowed]) => [path, Math.min(allowed, current[path] ?? 0)])
      .filter(([, allowed]) => Number(allowed) > 0)
      .sort(([a], [b]) => String(a).localeCompare(String(b)))
  );

const describe = (path: string) =>
  findComments(path, readFileSync(`${root}${path}`, "utf8"))
    .map(
      (comment) => `  ${path}:${comment.line}  ${comment.text.split("\n")[0]}`
    )
    .join("\n");

const baseline = readBaseline();
const current = countComments();
const tightened = tighten(baseline, current);

if (process.argv.includes("--list")) {
  const scope = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));
  const listed = Object.keys(current)
    .filter(
      (path) => scope.length === 0 || scope.some((dir) => path.startsWith(dir))
    )
    .sort();
  console.log(listed.map(describe).join("\n"));
  process.exit(0);
}

if (process.argv.includes("--update")) {
  writeFileSync(baselinePath, `${JSON.stringify(tightened, null, 2)}\n`);
  process.exit(0);
}

const added = Object.keys(current).filter(
  (path) => current[path] > (baseline[path] ?? 0)
);
const stale = JSON.stringify(tightened) !== JSON.stringify(baseline);

if (added.length > 0) {
  console.error(
    `Comments are banned. Name things so the code explains itself, record decisions in docs/adr, and file issues for hacks (see .agents/skills/delete-comment).\n${added.map(describe).join("\n")}`
  );
}
if (stale) {
  console.error(
    "Comments were removed, so the baseline can ratchet down: run `bun run fix` and commit scripts/comments/baseline.json."
  );
}
process.exit(added.length > 0 || stale ? 1 : 0);
