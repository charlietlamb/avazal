import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "../../..");
const CRYPTO_IMPORT =
  /from "@avazal\/crypto\/(?!(log-redaction|constant-time)")/;
const SOURCE = /\.tsx?$/;
const TEST = /\.test\.tsx?$/;
const ALLOWED = [
  /^packages\/[^/]+\/src\/repositories\//,
  /^packages\/crypto\//,
  /^packages\/db\/src\/keys\//,
  /^packages\/ledger\/src\/store\/(event-body|event-store-live|prepare-event|search-keys)\.ts$/,
  /^apps\/server\/src\/(app\.ts|layers\/|keys\/repositories\/|repositories\/)/,
];

const allowed = (path: string) => ALLOWED.some((pattern) => pattern.test(path));

const sourceFiles = () =>
  new TextDecoder()
    .decode(
      Bun.spawnSync(
        [
          "git",
          "ls-files",
          "--cached",
          "--others",
          "--exclude-standard",
          "--",
          ":(glob)packages/*/src/**",
          ":(glob)apps/*/src/**",
        ],
        {
          cwd: ROOT,
        }
      ).stdout
    )
    .split("\n")
    .filter(
      (path) =>
        SOURCE.test(path) && !TEST.test(path) && existsSync(resolve(ROOT, path))
    );

describe("crypto stays behind repositories", () => {
  test("only repositories, the crypto package and the server composition root import @avazal/crypto beyond log redaction and constant-time compare", () => {
    const offenders = sourceFiles().filter(
      (path) =>
        !allowed(path) &&
        CRYPTO_IMPORT.test(readFileSync(resolve(ROOT, path), "utf8"))
    );
    expect(offenders).toEqual([]);
  });

  test("server repositories may import @avazal/crypto but server routes may not", () => {
    expect(allowed("apps/server/src/repositories/shared-places.ts")).toBe(true);
    expect(allowed("apps/server/src/routes/shared/shared-places.ts")).toBe(
      false
    );
    expect(allowed("apps/server/src/routes/repositories/places.ts")).toBe(
      false
    );
  });
});
