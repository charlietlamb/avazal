import { readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

const RELATIVE_SPECIFIER =
  /(?:from|import)\s*\(?\s*["'](\.{1,2}\/[^"']*|\.{1,2})["']/g;
const IGNORED = /(^|\/)(node_modules|dist|\.output)\//;

const insideAny = (path: string, dirs: readonly string[]) =>
  dirs.some((dir) => path === dir || path.startsWith(`${dir}/`));

const isBenchOfflineGuard = (file: string, target: string) =>
  file === "apps/ledger-api/bench/bench-harness.ts" &&
  target === "scripts/e2e/offline-guard.mjs";

export const escapingImports = (root: string, ledgerDirs: readonly string[]) =>
  ledgerDirs
    .flatMap((dir) => [
      ...new Bun.Glob(`${dir}/**/*.{ts,tsx}`).scanSync({ cwd: root }),
    ])
    .filter((file) => !IGNORED.test(file))
    .flatMap((file) =>
      [...readFileSync(join(root, file), "utf8").matchAll(RELATIVE_SPECIFIER)]
        .map((match) => match[1] ?? "")
        .filter((specifier) => {
          const target = relative(
            root,
            resolve(root, dirname(file), specifier)
          );
          return !(
            insideAny(target, ledgerDirs) || isBenchOfflineGuard(file, target)
          );
        })
        .map((specifier) => `${file} imports ${specifier}`)
    );
