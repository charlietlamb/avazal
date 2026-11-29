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

const targets = {
  server: {
    app: "apps/server",
    withDevDependencies: false,
    files: [".dockerignore"],
    exclude: ["**/scripts/**"],
  },
  web: {
    app: "apps/web",
    withDevDependencies: true,
    files: ["turbo.json"],
    exclude: [],
  },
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

const workspaceDirs = ({ app, withDevDependencies }) => {
  const byName = workspacesByName();
  const seen = new Set();
  const visit = (dir, includeDev) => {
    if (seen.has(dir)) {
      return;
    }
    seen.add(dir);
    const { dependencies = {}, devDependencies = {} } = manifest(dir);
    const names = Object.keys(
      includeDev ? { ...dependencies, ...devDependencies } : dependencies
    );
    for (const name of names) {
      const dependency = byName.get(name);
      if (dependency) {
        visit(dependency, false);
      }
    }
  };
  visit(app, withDevDependencies);
  return [...seen].sort();
};

const pathsFor = (target) => [
  ...sharedFiles,
  ...target.files,
  ...workspaceDirs(target).map((dir) => `${dir}/**`),
  ...[...notShipped, ...target.exclude].map((glob) => `!${glob}`),
];

const asPathspec = (glob) =>
  glob.startsWith("!") ? `:(glob,exclude)${glob.slice(1)}` : `:(glob)${glob}`;

const [name, format] = process.argv.slice(2);
const target = targets[name];
if (!target) {
  process.stderr.write("usage: list.mjs server|web [--git]\n");
  process.exit(1);
}
const paths = pathsFor(target);
process.stdout.write(
  `${(format === "--git" ? paths.map(asPathspec) : paths).join("\n")}\n`
);
