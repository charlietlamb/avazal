import { SEED_CASES } from "./cases";
import { DEMO_CASES } from "./demo/mail";
import {
  bulkThreads,
  CATEGORY_THREADS,
  EDGE_THREADS,
} from "./scenario-threads";
import type { SeedCases, SeedThread } from "./seed-case";

const BULK_THREADS = 2000;

const withThreads = (threads: readonly SeedThread[]): SeedCases => ({
  ...SEED_CASES,
  threads,
});

const SCENARIOS: Readonly<Record<string, () => SeedCases>> = {
  canonical: () => SEED_CASES,
  empty: () => ({ threads: [], compose: [] }),
  three: () => withThreads(CATEGORY_THREADS.slice(0, 3)),
  categories: () => withThreads(CATEGORY_THREADS),
  edge: () => withThreads(EDGE_THREADS),
  bulk: () => withThreads(bulkThreads(BULK_THREADS)),
  mixed: () => withThreads([...EDGE_THREADS, ...SEED_CASES.threads]),
  demo: () => DEMO_CASES,
};

export const SCENARIO_NAMES = Object.keys(SCENARIOS);

export const seedScenario = (name: string): SeedCases | undefined =>
  SCENARIOS[name]?.();
