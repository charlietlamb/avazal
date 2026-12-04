import type { WorkspacePackage } from "./workspace-graph";

const LEDGER_DIR = /^(apps\/ledger-|packages\/ledger)/;

export const ledgerPackages = (graph: ReadonlyMap<string, WorkspacePackage>) =>
  [...graph.values()].filter(({ dir }) => LEDGER_DIR.test(dir));
