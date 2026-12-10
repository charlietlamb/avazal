import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export type Counts = Record<string, number>;

export const root = fileURLToPath(new URL("..", import.meta.url));

export const trackedFiles = (keep: (path: string) => boolean) =>
  Bun.spawnSync(["git", "ls-files"], { cwd: root })
    .stdout.toString()
    .split("\n")
    .filter((path) => keep(path) && existsSync(`${root}${path}`));

export const ratchet = (baselinePath: string, current: Counts) => {
  const baseline: Counts = existsSync(baselinePath)
    ? JSON.parse(readFileSync(baselinePath, "utf8"))
    : {};
  const tightened = Object.fromEntries(
    Object.entries(baseline)
      .map(([path, allowed]) => [path, Math.min(allowed, current[path] ?? 0)])
      .filter(([, allowed]) => Number(allowed) > 0)
      .sort(([a], [b]) => String(a).localeCompare(String(b)))
  );
  return {
    added: Object.keys(current).filter(
      (path) => (current[path] ?? 0) > (baseline[path] ?? 0)
    ),
    stale: JSON.stringify(tightened) !== JSON.stringify(baseline),
    update: () =>
      writeFileSync(baselinePath, `${JSON.stringify(tightened, null, 2)}\n`),
  };
};
