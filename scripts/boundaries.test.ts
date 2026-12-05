import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { bundleViolations } from "./boundaries/bundle-violations";
import { dependencyViolations } from "./boundaries/dependency-violations";
import knownEdgeList from "./boundaries/known-edges.json";
import {
  buildLedgerApiMetafile,
  ledgerApiEntry,
} from "./boundaries/ledger-api-metafile";
import { workspace } from "./boundaries/workspace";
import type { WorkspacePackage } from "./boundaries/workspace-graph";

const knownEdges: readonly string[] = knownEdgeList;
const { allowed, denied, graph, ledger, root } = workspace;
const roots = [
  ...ledger.map(({ name }) => name),
  ...[...allowed].filter((name) => graph.has(name)),
];

const edge = (chain: string[]) => chain.slice(-2).join(" -> ");
const fakeGraph = (entries: Record<string, string[]>) =>
  new Map<string, WorkspacePackage>(
    Object.entries(entries).map(([name, dependsOn]) => [
      name,
      { dependsOn, dir: name, name },
    ])
  );

describe("ledger dependency allowlist", () => {
  test("finds the ledger packages", () => {
    expect(ledger.map(({ name }) => name)).toEqual(
      expect.arrayContaining(["@avazal/ledger", "@avazal/ledger-api"])
    );
  });

  test("ledger and allowlisted packages reach only allowlisted workspace packages", () => {
    const violations = dependencyViolations(graph, roots, allowed);
    const unknown = violations.filter(
      (chain) => !knownEdges.includes(edge(chain))
    );
    expect(unknown.map((chain) => chain.join(" > "))).toEqual([]);
    const reported = new Set(violations.map(edge));
    expect(knownEdges.filter((known) => !reported.has(known))).toEqual([]);
  });

  test("reports the chain from a ledger package to a workspace package", () => {
    const fake = fakeGraph({
      "@avazal/ledger": ["@avazal/crypto"],
      "@avazal/crypto": ["@avazal/config", "@avazal/db"],
      "@avazal/config": [],
    });
    const violations = dependencyViolations(
      fake,
      ["@avazal/ledger"],
      new Set(["@avazal/ledger", "@avazal/crypto", "@avazal/config"])
    );
    expect(violations).toEqual([
      ["@avazal/ledger", "@avazal/crypto", "@avazal/db"],
    ]);
  });

  test("follows cycles once", () => {
    const fake = fakeGraph({
      "@avazal/a": ["@avazal/b"],
      "@avazal/b": ["@avazal/a"],
    });
    const both = new Set(["@avazal/a", "@avazal/b"]);
    expect(dependencyViolations(fake, ["@avazal/a"], both)).toEqual([]);
  });
});

describe("ledger api bundle", () => {
  const metafile = {
    inputs: {
      "apps/ledger-api/src/ledger-http.ts": {},
      "packages/ledger/src/store.ts": {},
      "packages/db-client/src/make-database.ts": {},
      "packages/db/src/schema/chat/x.ts": {},
      "/repo/packages/schema/src/public/catalog.ts": {},
      "node_modules/@avazal/slack/src/index.ts": {},
      "node_modules/effect/dist/Effect.js": {},
    },
  };

  test("lists inputs that come from denied workspace packages", () => {
    expect(bundleViolations(metafile, denied)).toEqual([
      "packages/db/src/schema/chat/x.ts",
      "/repo/packages/schema/src/public/catalog.ts",
      "node_modules/@avazal/slack/src/index.ts",
    ]);
  });

  test.skipIf(!existsSync(join(root, ledgerApiEntry)))(
    "the ledger api bundle contains no workspace package",
    async () => {
      const built = await buildLedgerApiMetafile(root);
      expect(bundleViolations(built, denied)).toEqual([]);
    }
  );
});
