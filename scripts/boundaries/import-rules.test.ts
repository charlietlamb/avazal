import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { escapingImports } from "./escaping-imports";
import { lintFixtures } from "./lint-fixtures";
import { workspace } from "./workspace";

const { denied, ledgerTrees, root } = workspace;

const deniedImports = [
  "@avazal/db",
  "@avazal/db/schema/chat/x",
  "@avazal/schema/public/catalog",
  "@avazal/workspace-auth/server",
  "../../../packages/db/src/schema",
  "../../../../apps/web/src/main",
  ...denied.map(({ name }) => `${name}/x`),
];
const allowedImports = [
  "@avazal/db-client/make-database",
  "@avazal/ui/lib/utils",
  "@avazal/crypto/scopes/scope",
  "@avazal/agent-api/mcp-handler",
  "effect",
  "./sibling",
  "../src/sibling",
];

const source = (specifier: string) =>
  `import { x } from "${specifier}";\n\nexport const y = x;\n`;
const deniedFile = (index: number) => `packages/ledger/src/denied-${index}.ts`;
const allowedFile = (index: number) =>
  `packages/ledger/src/allowed-${index}.ts`;

const result = lintFixtures({
  ...Object.fromEntries(
    deniedImports.map((specifier, i) => [deniedFile(i), source(specifier)])
  ),
  ...Object.fromEntries(
    allowedImports.map((specifier, i) => [allowedFile(i), source(specifier)])
  ),
  "apps/ledger-api/src/denied.ts": source("@avazal/db/schema/chat/x"),
  "apps/web/src/ledger/denied-package.ts": source("@avazal/schema/x"),
  "apps/web/src/ledger/denied-app.ts": source("@/lib/auth/auth-client"),
  "apps/web/src/ledger/allowed.ts": source("@/ledger/api/ledger"),
  "apps/web/src/workspace.ts": source("@avazal/db/schema/chat/x"),
  "apps/web/src/routes/index.tsx": source("@/lib/auth/auth-client"),
  "packages/db/src/workspace.ts": source("@avazal/schema/x"),
});

describe("ledger import rules", () => {
  test("a ledger file importing @avazal/db/schema/chat/x fails", () => {
    expect(result.exitCode).not.toBe(0);
    expect(result.output).toContain("lint/style/noRestrictedImports");
    expect(result.flagged).toContain(deniedFile(1));
  });

  test("denies every workspace package and every relative escape", () => {
    const missed = deniedImports.filter(
      (_, i) => !result.flagged.includes(deniedFile(i))
    );
    expect(missed).toEqual([]);
  });

  test("allows allowlisted packages, externals and local imports", () => {
    const wrong = allowedImports.filter((_, i) =>
      result.flagged.includes(allowedFile(i))
    );
    expect(wrong).toEqual([]);
  });

  test("applies to apps/ledger-* and only to the ledger trees", () => {
    expect(result.flagged).toContain("apps/ledger-api/src/denied.ts");
    expect(result.flagged).not.toContain("apps/web/src/workspace.ts");
    expect(result.flagged).not.toContain("apps/web/src/routes/index.tsx");
    expect(result.flagged).not.toContain("packages/db/src/workspace.ts");
  });
});

describe("dashboard tree", () => {
  test("reaches apps/web only through @/ledger", () => {
    expect(result.flagged).toContain("apps/web/src/ledger/denied-package.ts");
    expect(result.flagged).toContain("apps/web/src/ledger/denied-app.ts");
    expect(result.flagged).not.toContain("apps/web/src/ledger/allowed.ts");
  });
});

describe("ledger relative imports", () => {
  test("ledger sources stay inside the ledger trees except for the benchmark offline guard", () => {
    expect(escapingImports(root, ledgerTrees)).toEqual([]);
  });

  test("detects relative imports that leave the ledger trees", () => {
    const dir = mkdtempSync(join(tmpdir(), "escaping-imports-"));
    mkdirSync(join(dir, "packages/ledger/src"), { recursive: true });
    writeFileSync(
      join(dir, "packages/ledger/src/a.ts"),
      'import { a } from "./b";\nimport { c } from "../../db/src/c";\n'
    );
    const escaping = escapingImports(dir, ["packages/ledger"]);
    rmSync(dir, { force: true, recursive: true });
    expect(escaping).toEqual([
      "packages/ledger/src/a.ts imports ../../db/src/c",
    ]);
  });

  test("only the benchmark harness may import the offline guard", () => {
    const dir = mkdtempSync(join(tmpdir(), "bench-guard-imports-"));
    const bench = "apps/ledger-api/bench";
    const guard = "../../../scripts/e2e/offline-guard.mjs";
    const other = "../../../scripts/e2e/other.mjs";
    try {
      mkdirSync(join(dir, bench), { recursive: true });
      writeFileSync(
        join(dir, bench, "bench-harness.ts"),
        `import "${guard}";\nimport "${other}";\n`
      );
      writeFileSync(join(dir, bench, "bench-other.ts"), `import "${guard}";\n`);
      expect(escapingImports(dir, ["apps/ledger-api"]).sort()).toEqual([
        `${bench}/bench-harness.ts imports ${other}`,
        `${bench}/bench-other.ts imports ${guard}`,
      ]);
    } finally {
      rmSync(dir, { force: true, recursive: true });
    }
  });
});
