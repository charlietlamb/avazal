import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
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
    entries: ["apps/web/src", "apps/web/vite.config.ts"],
    files: ["turbo.json"],
    exclude: [],
  },
};

const IMPORT = /(?:\bfrom|\bimport|@import)\s*\(?\s*["']([^"']+)["']/g;
const WORKSPACE_IMPORT = /^(@avazal\/[^/]+)(\/.+)?$/;
const SOURCE = /\.(?:[cm]?[jt]sx?|css)$/;
const TEST = /\.test\.tsx?$/;
const EXTENSIONS = [
  "",
  ".ts",
  ".tsx",
  ".js",
  ".mjs",
  "/index.ts",
  "/index.tsx",
];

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

const isFile = (path) => existsSync(path) && statSync(path).isFile();

const sourceFiles = (path) =>
  isFile(path)
    ? [path]
    : readdirSync(path, { recursive: true, encoding: "utf8" })
        .filter((name) => SOURCE.test(name) && !TEST.test(name))
        .filter((name) => !name.split("/").includes("node_modules"))
        .map((name) => join(path, name));

const resolveFile = (base) =>
  [base, base.replace(SOURCE, "")]
    .flatMap((stem) => EXTENSIONS.map((extension) => stem + extension))
    .find(isFile);

const exportedFile = (dir, subpath = "") => {
  const key = `.${subpath}`;
  for (const [pattern, target] of Object.entries(manifest(dir).exports ?? {})) {
    const [prefix, suffix] = pattern.split("*");
    const match =
      suffix === undefined
        ? key === pattern && ""
        : key.startsWith(prefix) &&
          key.endsWith(suffix) &&
          key.slice(prefix.length, key.length - suffix.length);
    if (match !== false && typeof target === "string") {
      return resolveFile(join(root, dir, target.replace("*", match)));
    }
  }
};

const importedFiles = (file, spec, app, byName, dirs) => {
  if (spec.startsWith(".")) {
    return [resolveFile(join(dirname(file), spec))];
  }
  if (spec.startsWith("@/")) {
    return [resolveFile(join(root, app, "src", spec.slice(2)))];
  }
  const [, name, subpath] = spec.match(WORKSPACE_IMPORT) ?? [];
  const dir = byName.get(name);
  if (!dir) {
    return [];
  }
  dirs.add(dir);
  const exported = exportedFile(dir, subpath);
  return exported ? [exported] : sourceFiles(join(root, dir, "src"));
};

const importedDirs = ({ app, entries }) => {
  const byName = workspacesByName();
  const dirs = new Set([app]);
  const seen = new Set();
  const queue = entries.flatMap((entry) => sourceFiles(join(root, entry)));
  while (queue.length > 0) {
    const file = queue.pop();
    if (!file || seen.has(file)) {
      continue;
    }
    seen.add(file);
    for (const [, spec] of readFileSync(file, "utf8").matchAll(IMPORT)) {
      queue.push(...importedFiles(file, spec, app, byName, dirs));
    }
  }
  return [...dirs].sort();
};

const pathsFor = (target) => [
  ...sharedFiles,
  ...target.files,
  ...(target.entries ? importedDirs(target) : workspaceDirs(target)).map(
    (dir) => `${dir}/**`
  ),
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
