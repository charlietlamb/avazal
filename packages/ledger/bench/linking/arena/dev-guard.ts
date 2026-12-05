import { readFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import { CODE, directReads, importGraph } from "./isolation";

export const PACKAGE = resolve(import.meta.dir, "../../..");

export const ALLOWLIST = [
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

const DATA = [
  "bench/linking/arena/caps.json",
  "bench/linking/results/jev-spend.json",
];

interface Review {
  readonly children?: readonly string[];
  readonly reads: string;
  readonly sha256: string;
}

const REVIEWED: Record<string, Review> = {
  "bench/linking/arena/file-lock.race.ts": {
    reads: "appends to the log path its parent test passes",
    sha256: "8a09e818bd6178c7e6b9c37455655c7fe089dfa5b2600febef3f777dc9189118",
  },
  "bench/linking/arena/file-lock.test.ts": {
    children: ["bench/linking/arena/file-lock.race.ts"],
    reads: "temp dirs; spawns file-lock.race.ts and the true binary",
    sha256: "6a4023f4fddd5e1d5536b87312afbd3a0c3bea786050ccb57131e7570aa04224",
  },
  "bench/linking/arena/file-lock.ts": {
    reads: "lock files beside the path its caller passes",
    sha256: "4be0b8334b6e20afda80e1d51750412a1f08b9067506cbbe53db73f41076fe61",
  },
  "bench/linking/arena/isolation.test.ts": {
    reads: "temp dirs; lists approach file names",
    sha256: "0e8e901b102a019996a4bf8ab85b0edc5f2ab1ee943a74c279bb350df82ac6d0",
  },
  "bench/linking/arena/isolation.ts": {
    reads: "source of unrestricted modules; stops at restricted paths",
    sha256: "2ef718e833ca0509be07dc6d87f3742bfaa8b4f55fe455ad4c84364acc927a93",
  },
  "bench/linking/arena/jev.ts": {
    reads: "receipt and cache paths its caller passes",
    sha256: "34f2287a1680955b737fc2c0945f7f39c5585e5b3f2fda9696dc0b0850161b4a",
  },
  "bench/linking/arena/run-id.test.ts": {
    reads: "temp dirs",
    sha256: "30256d783caab7acc401a5ac7a361ef67d7e8d8b74027b81a931226ae3627dc1",
  },
  "bench/linking/arena/spend-ledger.test.ts": {
    children: ["bench/linking/arena/spend-ledger.race.ts"],
    reads: "temp dirs; spawns spend-ledger.race.ts",
    sha256: "86047941d02e5163219f6c793c92961254df3f13901e590f09501fab44ce9620",
  },
  "bench/linking/arena/spend-ledger.ts": {
    reads: "the ledger path its caller passes",
    sha256: "44e66f70a8230cba1053eb95d969c6555eae564e7a1b37450f3746dab0bde00b",
  },
  "bench/linking/jev-disk.ts": {
    reads: "the Jev cache path its caller passes",
    sha256: "824b19c7ed001b56b3dc57615d60ffa962b95adff814fb166c98453543f04a14",
  },
  "bench/linking/work-item-cache.ts": {
    reads: "the Jev cache path its caller passes",
    sha256: "65efd50ec893b781c4ddca41ff5b09dace71fa775b683f4beb621a5b2b4ccbf4",
  },
  "bench/spike-data.ts": {
    reads: "src/postgres/schema.sql",
    sha256: "acd95fad39e3000575087643f1298762dd47299de8c70cb75fb5627f9556986a",
  },
};

const sha256 = (file: string) =>
  new Bun.CryptoHasher("sha256").update(readFileSync(file)).digest("hex");

const closure = (
  entries: readonly string[],
  reviewed: Record<string, Review>
): ReturnType<typeof importGraph> => {
  const graph = importGraph(entries);
  const children = graph.files
    .flatMap((file) => reviewed[relative(PACKAGE, file)]?.children ?? [])
    .map((child) => resolve(PACKAGE, child))
    .filter((child) => !entries.includes(child));
  return children.length > 0
    ? closure([...entries, ...children], reviewed)
    : graph;
};

const fileRefusals =
  (reviewed: Record<string, Review>) =>
  (file: string): readonly string[] => {
    const name = relative(PACKAGE, file);
    if (!CODE.test(file)) {
      return DATA.includes(name) ? [] : [`unreviewed data import: ${name}`];
    }
    const access = directReads(file);
    const review = reviewed[name];
    if (access.length === 0) {
      return [];
    }
    if (review === undefined) {
      return access.map((reason) => `unreviewed file access: ${reason}`);
    }
    const current = sha256(file);
    return current === review.sha256
      ? []
      : [`changed since its file access was reviewed: ${name} ${current}`];
  };

export const devRefusals = (
  entries: readonly string[] = ALLOWLIST,
  reviewed = REVIEWED
) => {
  const { files, hits, unresolved } = closure(
    entries.map((entry) => resolve(PACKAGE, entry)),
    reviewed
  );
  return [
    ...hits.map((hit) => `reaches a restricted input: ${hit}`),
    ...unresolved.map((edge) => `unresolved import: ${edge}`),
    ...files.flatMap(fileRefusals(reviewed)),
  ];
};
