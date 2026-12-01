import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import { docsFiles, REGENERATE } from "./reference";

const committed = (path: string) => readFile(path, "utf8").catch(() => "");

describe("generated docs", () => {
  for (const file of docsFiles()) {
    test(`${basename(file.path)} matches the public API`, async () => {
      const current = await committed(file.path);
      if (current !== file.content) {
        throw new Error(
          `${basename(file.path)} is stale. Run \`${REGENERATE}\` and commit the result.`
        );
      }
      expect(current).toBe(file.content);
    });
  }
});
