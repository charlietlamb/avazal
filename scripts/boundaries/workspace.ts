import { fileURLToPath } from "node:url";
import { allowedPackages } from "./allowed-packages";
import { ledgerPackages } from "./ledger-packages";
import { readWorkspaceGraph } from "./workspace-graph";

const root = fileURLToPath(new URL("../..", import.meta.url));
const graph = readWorkspaceGraph(root);
const ledger = ledgerPackages(graph);
const allowed = new Set([
  ...allowedPackages,
  ...ledger.map(({ name }) => name),
]);

const DASHBOARD_TREE = "apps/web/src/ledger";

export const workspace = {
  allowed,
  denied: [...graph.values()].filter(({ name }) => !allowed.has(name)),
  graph,
  ledger,
  ledgerTrees: [...ledger.map(({ dir }) => dir), DASHBOARD_TREE],
  root,
};
