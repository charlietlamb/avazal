import { expect, test } from "bun:test";

const root = new URL("../../../", import.meta.url);
const ledger = "packages/ledger/";
const postgres = `${ledger}src/postgres/`;
const bench = `${ledger}bench/`;
const scenarios = `${ledger}scenarios/`;
const tests = `${ledger}tests/`;
const paths = (dir: string, files: readonly string[]) =>
  new Set(files.map((file) => dir + file));

const adapterModules = paths(postgres, [
  "append.ts",
  "chain-neighbors.ts",
  "chain-result.ts",
  "chain-wave.ts",
  "chain.ts",
  "event-row.ts",
  "local.ts",
  "match.ts",
  "normalize.ts",
  "page.ts",
  "people.ts",
  "read-filters.ts",
  "schema.sql",
  "search.ts",
  "store.ts",
  "timeline.ts",
  "triggers.ts",
  "visible.ts",
]);
const harnessModules = paths(bench, [
  "chain-iterative.ts",
  "chain-materialized.ts",
  "fanout.ts",
  "index-variant-fixture.ts",
  "index-variant-queries.ts",
  "index-variants.ts",
  "measure.ts",
  "run.ts",
  "search-ingest.ts",
  "seed.ts",
  "spike-data.ts",
  "workload.ts",
  "write.ts",
]);
harnessModules.add(`${postgres}spikes/dataset.ts`);
harnessModules.add(`${tests}postgres-fixture.ts`);
harnessModules.add(`${scenarios}scenario-ledger.ts`);
const projectionAdapters = paths(`${scenarios}projection/`, [
  "scenario-projection.ts",
  "projection-postgres.ts",
]);

const qualifiedTable =
  /\bledger"?\s*\.\s*"?(?:events|identities|people|refs|sources|triggers|watermarks)\b/iu;
const unqualifiedTable =
  /\b(?:from|join|into|update|truncate|table|using|copy|references|on)\s+(?:if\s+(?:not\s+)?exists\s+)?(?:only\s+)?"?(?:events|identities|people|refs|sources|triggers|watermarks)(?="|\s|[;(]|$)/iu;
const ledgerSchema =
  /\b(?:create|alter|drop)\s+schema\s+(?:if\s+(?:not\s+)?exists\s+)?"?ledger\b/iu;
const rawSql = /\bsql\s*(?:[.(`]|<[^;`]+>\s*`)|\bBun\.sql\b/iu;
const bunSql = /\bSQL\b/u;
const sqlClient =
  /^(?:@effect\/sql(?:-pg)?(?:\/|$)|pg$|postgres$|bun:sqlite$)/u;
const moduleSpecifier =
  /\b(?:from\s*|import\s*\(?\s*|require\s*\(\s*)["']([^"']+)["']/gu;
const dependency = /(?:^|\/)node_modules\//u;
const entry =
  /^packages\/ledger\/src\/postgres\/(?:store|local)(?:\.[cm]?ts|\.js)?$/u;

const importPath = (file: string, specifier: string) => {
  if (specifier.startsWith(".")) {
    return new URL(specifier, new URL(file, root)).pathname.slice(
      root.pathname.length
    );
  }
  if (specifier.startsWith("@avazal/ledger/")) {
    const subpath = specifier.slice("@avazal/ledger/".length);
    return subpath.startsWith("bench/") || subpath.startsWith("src/")
      ? ledger + subpath
      : `${ledger}src/${subpath}`;
  }
  return specifier;
};

const escapesBoundary = (file: string, code: string) => {
  const adapter = adapterModules.has(file);
  const harness = harnessModules.has(file);
  const projection = projectionAdapters.has(file);
  const ledgerCode =
    file.startsWith(ledger) || file.startsWith("apps/ledger-api/");
  if (
    !(adapter || harness) &&
    (qualifiedTable.test(code) ||
      ledgerSchema.test(code) ||
      (ledgerCode &&
        (unqualifiedTable.test(code) || (!projection && rawSql.test(code)))))
  ) {
    return true;
  }

  const fixtureConsumer = file === `${tests}store-pagination.ts`;
  return Array.from(code.matchAll(moduleSpecifier)).some(([, fileName]) => {
    const target = importPath(file, fileName);
    if (fileName === "bun" && ledgerCode && bunSql.test(code)) {
      return !(adapter || harness);
    }
    if (sqlClient.test(fileName)) {
      return ledgerCode && !(adapter || harness || projection);
    }
    if (target.startsWith(bench) || target.startsWith(`${postgres}spikes/`)) {
      return !(
        file.startsWith(bench) ||
        (file.startsWith(scenarios) && target === `${bench}measure`) ||
        (file === `${scenarios}scenario-ledger.ts` &&
          target === `${bench}spike-data`) ||
        (fixtureConsumer && target === `${bench}spike-data`)
      );
    }
    return (
      target.startsWith(postgres) &&
      !(
        entry.test(target) ||
        adapter ||
        harness ||
        (fixtureConsumer && target === `${postgres}page`)
      )
    );
  });
};

test("keeps ledger SQL and adapter internals behind EventStore", async () => {
  const files = new Bun.Glob("{apps,packages}/**/*.{ts,tsx,mts,cts,sql}");
  const offenders: string[] = [];
  for (const file of files.scanSync({ cwd: root.pathname })) {
    if (file === `${tests}sql-boundary.test.ts` || dependency.test(file)) {
      continue;
    }
    const code = await Bun.file(new URL(file, root)).text();
    if (escapesBoundary(file, code)) {
      offenders.push(file);
    }
  }
  expect(offenders.sort()).toEqual([]);
});

test("recognizes unqualified SQL, raw SQL tags, and adapter imports", () => {
  const serving = "apps/ledger-api/src/example.ts";
  for (const code of [
    'SELECT * FROM "events"',
    "UPDATE refs SET basis = 'verified'",
    "sql`SELECT 1`",
    "sql.unsafe(query)",
    'import { makeChain } from "@avazal/ledger/postgres/chain"',
    'import("../src/postgres/match")',
  ]) {
    expect(
      escapesBoundary(
        code.startsWith("import(") ? `${tests}example.ts` : serving,
        code
      )
    ).toBe(true);
  }
  expect(
    escapesBoundary(
      serving,
      'import { EventStoreLive } from "@avazal/ledger/postgres/store"'
    )
  ).toBe(false);
});
