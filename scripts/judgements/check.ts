import { readFileSync } from "node:fs";
import { type Counts, ratchet, root, trackedFiles } from "../ratchet";
import { findHeuristics } from "./find";

const JUDGED = /^packages\/ledger\/src\/(asks|inbox)\/.*(?<!\.test)\.ts$/;

const found = (path: string) =>
  findHeuristics(path, readFileSync(`${root}${path}`, "utf8"));

const current: Counts = Object.fromEntries(
  trackedFiles((path) => JUDGED.test(path))
    .map((path) => [path, found(path).length] as const)
    .filter(([, count]) => count > 0)
);
const { added, stale, update } = ratchet(
  `${root}scripts/judgements/baseline.json`,
  current
);

if (process.argv.includes("--update")) {
  update();
  process.exit(0);
}

if (added.length > 0) {
  console.error(
    `Time windows and regexes in asks and inbox code can only go down. Gather candidates and let Jev judge what a message means (docs/ledger/principles.md, principle 7).\n${added
      .flatMap((path) =>
        found(path).map(({ line, text }) => `  ${path}:${line}  ${text}`)
      )
      .join("\n")}`
  );
}
if (stale) {
  console.error(
    "Heuristics were removed, so the baseline can ratchet down: run `bun run fix` and commit scripts/judgements/baseline.json."
  );
}
process.exit(added.length > 0 || stale ? 1 : 0);
