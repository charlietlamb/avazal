import { deploysOf } from "./shared-deploy";
import type { Facts, SharedBuilt } from "./shared-facts";
import { standupsOf } from "./shared-standup";
import { multiThreadsOf } from "./shared-thread";

export const buildShared = (facts: readonly Facts[]): SharedBuilt[] => [
  ...standupsOf(facts),
  ...multiThreadsOf(facts),
  ...deploysOf(facts),
];
