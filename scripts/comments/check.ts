import { readFileSync } from "node:fs";
import { type Counts, ratchet, root, trackedFiles } from "../ratchet";
import { findComments } from "./find";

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

const countComments = () => {
  const counts: Counts = {};
  for (const path of trackedFiles(
    (file) =>
      SOURCE.test(file) && !VENDORED.some((pattern) => pattern.test(file))
  )) {
    const found = findComments(path, readFileSync(`${root}${path}`, "utf8"));
    if (found.length > 0) {
      counts[path] = found.length;
    }
  }
  return counts;
};

const describe = (path: string) =>
  findComments(path, readFileSync(`${root}${path}`, "utf8"))
    .map(
      (comment) => `  ${path}:${comment.line}  ${comment.text.split("\n")[0]}`
    )
    .join("\n");

const current = countComments();
const { added, stale, update } = ratchet(
  `${root}scripts/comments/baseline.json`,
  current
);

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
  update();
  process.exit(0);
}

if (added.length > 0) {
  console.error(
    `Comments are banned. Name things so the code explains itself, record decisions in the pull request, and file issues for hacks (see .agents/skills/delete-comment).\n${added.map(describe).join("\n")}`
  );
}
if (stale) {
  console.error(
    "Comments were removed, so the baseline can ratchet down: run `bun run fix` and commit scripts/comments/baseline.json."
  );
}
process.exit(added.length > 0 || stale ? 1 : 0);
