import type { WorkspacePackage } from "./workspace-graph";

export const dependencyViolations = (
  graph: ReadonlyMap<string, WorkspacePackage>,
  roots: readonly string[],
  allowed: ReadonlySet<string>
) => {
  const visited = new Set<string>();
  const violations: string[][] = [];
  const visit = (chain: string[]) => {
    const name = chain.at(-1) ?? "";
    if (visited.has(name)) {
      return;
    }
    visited.add(name);
    for (const dependency of graph.get(name)?.dependsOn ?? []) {
      if (allowed.has(dependency)) {
        visit([...chain, dependency]);
      } else {
        violations.push([...chain, dependency]);
      }
    }
  };
  for (const root of roots) {
    visit([root]);
  }
  return violations;
};
