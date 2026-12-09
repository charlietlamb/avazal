import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "../../..");
const CRYPTO_IMPORT =
  /from "@avazal\/crypto\/(?!(log-redaction|constant-time|webhooks\/slack-v0)")/;
const SOURCE = /\.tsx?$/;
const TEST = /\.test\.tsx?$/;
const ALLOWED = [
  /^packages\/[^/]+\/src\/repositories\//,
  /^packages\/crypto\//,
  /^packages\/db\/src\/(keys\/|schema\/crypto\/data-keys\.ts$)/,
  /^packages\/ledger\/src\/db\/(data-key-store-live|tables\/data-keys)\.ts$/,
  /^packages\/ledger\/src\/store\/(event-body|prepare-event|search-keys|store-methods)\.ts$/,
  /^packages\/ledger\/src\/intake\/store\/(delivery-payload|source-repository)\.ts$/,
  /^packages\/ledger\/src\/identity\/match\/store\/sealed-contact\.ts$/,
  /^packages\/ledger\/src\/triggers\/store\/trigger-spec\.ts$/,
  /^packages\/ledger\/src\/sent\/store\/sent-log-live\.ts$/,
  /^packages\/ledger\/src\/sources\/slack\/(purge|store)\//,
  /^packages\/ledger\/src\/work\/store\/(emit|tx-rows|work-deriver-live)\.ts$/,
  /^apps\/ledger-api\/src\/(ledger-api-live\.ts|slack-live\.ts|routes\/health\.ts|agent\/ledger-mcp\.ts)$/,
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
  test("only repositories, the crypto package and the server composition root import @avazal/crypto beyond log redaction, constant-time compare and webhook signatures", () => {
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
