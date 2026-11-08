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
  /^apps\/server\/src\/(app\.ts|layers\/|keys\/repositories\/)/,
];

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
        !ALLOWED.some((allowed) => allowed.test(path)) &&
        CRYPTO_IMPORT.test(readFileSync(resolve(ROOT, path), "utf8"))
    );
    expect(offenders).toEqual([]);
  });
});
