import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url));
const RESTRICTED = /^(\S+?):\d+:\d+ lint\/style\/noRestrictedImports/gm;

interface BiomeConfig {
  overrides: object[];
}

const fixtureConfig = () => {
  const config = Bun.JSONC.parse(
    readFileSync(join(root, "biome.jsonc"), "utf8")
  ) as BiomeConfig;
  return {
    ...config,
    $schema: undefined,
    extends: [
      join(root, "node_modules/ultracite/config/biome/core/biome.jsonc"),
    ],
    files: {},
    overrides: config.overrides.filter((override) =>
      JSON.stringify(override).includes("noRestrictedImports")
    ),
    vcs: { enabled: false },
  };
};

export const lintFixtures = (sources: Record<string, string>) => {
  const dir = mkdtempSync(join(tmpdir(), "boundary-fixtures-"));
  try {
    writeFileSync(join(dir, "biome.json"), JSON.stringify(fixtureConfig()));
    for (const [path, source] of Object.entries(sources)) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), source);
    }
    const result = Bun.spawnSync(
      [
        join(root, "node_modules/.bin/biome"),
        "lint",
        "--colors=off",
        "--max-diagnostics=none",
        ...Object.keys(sources),
      ],
      { cwd: dir }
    );
    const output = `${result.stdout}${result.stderr}`;
    return {
      exitCode: result.exitCode,
      flagged: [...output.matchAll(RESTRICTED)].map((match) => match[1] ?? ""),
      output,
    };
  } finally {
    rmSync(dir, { force: true, recursive: true });
  }
};
