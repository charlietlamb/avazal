import type { WorkspacePackage } from "./workspace-graph";

export interface Metafile {
  inputs: Record<string, unknown>;
}

export const bundleViolations = (
  metafile: Metafile,
  denied: readonly Pick<WorkspacePackage, "dir" | "name">[]
) =>
  Object.keys(metafile.inputs).filter((input) =>
    denied.some(
      ({ dir, name }) =>
        input.startsWith(`${dir}/`) ||
        input.includes(`/${dir}/`) ||
        input.includes(`node_modules/${name}/`)
    )
  );
