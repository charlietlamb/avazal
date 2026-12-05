import { resolve } from "node:path";
import { goldReachable } from "./arena/isolation";

const PACKAGE = resolve(import.meta.dir, "../..");
const ALLOWLIST = [
  "bench/linking/approaches/agentic/as-of-lookups.test.ts",
  "bench/linking/approaches/agentic/experiment.test.ts",
  "bench/linking/approaches/agentic/lookup-loop.test.ts",
  "bench/linking/approaches/agentic/route.test.ts",
  "bench/linking/approaches/judge/calibration.test.ts",
  "bench/linking/approaches/retrieval/shortlist.test.ts",
  "bench/linking/approaches/structure/structure.test.ts",
  "bench/linking/arena/file-lock.test.ts",
  "bench/linking/arena/isolation.test.ts",
  "bench/linking/arena/run-id.test.ts",
  "bench/linking/arena/spend-ledger.test.ts",
  "tests/links/cascade.test.ts",
  "tests/links/manifest.test.ts",
  "tests/links/rejection.test.ts",
  "tests/links/revise.test.ts",
  "tests/links/structural.test.ts",
  "tests/search-config.test.ts",
  "tests/store.test.ts",
];

const reached = goldReachable(ALLOWLIST.map((file) => resolve(PACKAGE, file)));
if (reached.length > 0) {
  throw new Error(
    `dev-only tests reach gold, corpora or confirm data:\n${reached.join("\n")}`
  );
}
const { exitCode } = Bun.spawnSync(
  ["bun", "test", ...ALLOWLIST.map((file) => `./${file}`)],
  { cwd: PACKAGE, stdio: ["inherit", "inherit", "inherit"] }
);
process.exit(exitCode);
