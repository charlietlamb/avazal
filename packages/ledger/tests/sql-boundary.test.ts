import { expect, test } from "bun:test";

const root = new URL("../../../", import.meta.url);
const postgres = "packages/ledger/src/postgres/";
const fixture = "packages/ledger/tests/postgres-fixture.ts";
const ledgerTable =
  /\bledger\b"?\s*\.\s*"?(?:events|identities|people|refs|sources|triggers|watermarks)\b/iu;
const ledgerSchema =
  /\b(?:create|alter|drop)\s+schema\s+(?:if\s+(?:not\s+)?exists\s+)?"?ledger\b/iu;
const dependency = /(?:^|\/)node_modules\//u;

test("keeps ledger SQL in the PostgreSQL adapter except test fixture setup", async () => {
  const files = new Bun.Glob("{apps,packages}/**/*.{ts,sql}").scanSync({
    cwd: root.pathname,
  });
  const offenders: string[] = [];
  for (const file of files) {
    if (
      file.startsWith(postgres) ||
      file === fixture ||
      dependency.test(file)
    ) {
      continue;
    }
    const code = await Bun.file(new URL(file, root)).text();
    if (ledgerTable.test(code) || ledgerSchema.test(code)) {
      offenders.push(file);
    }
  }
  expect(offenders.sort()).toEqual([]);
});
