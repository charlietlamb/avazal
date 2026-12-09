import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url));

const sharedFiles = [
  "package.json",
  "bun.lock",
  "bunfig.toml",
  "tsconfig.json",
  "patches/**",
];

const notShipped = [
  "**/tests/**",
  "**/test/**",
  "**/e2e/**",
  "**/bench/**",
  "**/evals/**",
  "**/*.test.ts",
  "**/*.test.tsx",
  "**/*.md",
];

const server = {
  app: "apps/server",
  files: [".dockerignore"],
  include: ["packages/ui/src/styles/theme.css"],
  exclude: ["**/scripts/**"],
};

const manifest = (dir) =>
  JSON.parse(readFileSync(join(root, dir, "package.json"), "utf8"));

const workspacesByName = () =>
  new Map(
    ["apps", "packages"]
      .flatMap((parent) =>
        readdirSync(join(root, parent)).map((name) => `${parent}/${name}`)
      )
      .filter((dir) => existsSync(join(root, dir, "package.json")))
      .map((dir) => [manifest(dir).name, dir])
  );

const workspaceDirs = (app) => {
  const byName = workspacesByName();
  const seen = new Set();
  const visit = (dir) => {
    if (seen.has(dir)) {
      return;
    }
    seen.add(dir);
    for (const name of Object.keys(manifest(dir).dependencies ?? {})) {
      const dependency = byName.get(name);
      if (dependency) {
        visit(dependency);
      }
    }
  };
  visit(app);
  return [...seen].sort();
};

const pathsFor = (target) => [
  ...sharedFiles,
  ...target.files,
  ...workspaceDirs(target.app).map((dir) => `${dir}/**`),
  ...target.include,
  ...[...notShipped, ...target.exclude].map((glob) => `!${glob}`),
];

const asPathspec = (glob) =>
  glob.startsWith("!") ? `:(glob,exclude)${glob.slice(1)}` : `:(glob)${glob}`;

const [name, format] = process.argv.slice(2);
if (name !== "server") {
  process.stderr.write("usage: list.mjs server [--git]\n");
  process.exit(1);
}
const paths = pathsFor(server);
process.stdout.write(
  `${(format === "--git" ? paths.map(asPathspec) : paths).join("\n")}\n`
);
