import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";

export interface WorkspacePackage {
  dependsOn: string[];
  dir: string;
  name: string;
}

interface PackageJson {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  name: string;
  peerDependencies?: Record<string, string>;
  workspaces?: string[];
}

const readPackageJson = (path: string): PackageJson =>
  JSON.parse(readFileSync(path, "utf8"));

const workspaceDependencies = (manifest: PackageJson) => [
  ...new Set(
    [
      manifest.dependencies,
      manifest.devDependencies,
      manifest.peerDependencies,
    ].flatMap((group) =>
      Object.keys(group ?? {}).filter((name) => name.startsWith("@avazal/"))
    )
  ),
];

export const readWorkspaceGraph = (root: string) => {
  const { workspaces = [] } = readPackageJson(join(root, "package.json"));
  const manifests = workspaces.flatMap((pattern) => [
    ...new Bun.Glob(`${pattern}/package.json`).scanSync({ cwd: root }),
  ]);
  return new Map<string, WorkspacePackage>(
    manifests.map((manifestPath) => {
      const manifest = readPackageJson(join(root, manifestPath));
      return [
        manifest.name,
        {
          dependsOn: workspaceDependencies(manifest),
          dir: dirname(manifestPath),
          name: manifest.name,
        },
      ];
    })
  );
};
