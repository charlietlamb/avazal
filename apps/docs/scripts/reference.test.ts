import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { DOCS_URL } from "@avazal/schema/public/docs";
import { Glob } from "bun";
import { DOCS_ROOT, docsFiles } from "./reference";

describe("published docs", () => {
  for (const file of docsFiles()) {
    const name = relative(DOCS_ROOT, file.path);
    test(`${name} matches the code`, async () => {
      expect(await readFile(file.path, "utf8")).toBe(file.content);
    });
  }

  test("API Reference publishes only the generated Ledger spec", async () => {
    const config = JSON.parse(
      await readFile(join(DOCS_ROOT, "docs.json"), "utf8")
    );
    const specs = Array.from(new Glob("*/openapi.json").scanSync(DOCS_ROOT));
    expect(specs.sort()).toEqual([
      "api-reference/openapi.json",
      "ledger-reference/openapi.json",
    ]);
    expect(config.api.openapi).toBeUndefined();
    expect(
      config.navigation.tabs.map((tab: { tab: string }) => tab.tab)
    ).toEqual(["Documentation", "API Reference"]);
    expect(
      config.navigation.tabs
        .filter((tab: { openapi?: string }) => tab.openapi)
        .map(({ tab, openapi }: { tab: string; openapi: string }) => ({
          tab,
          openapi,
        }))
    ).toEqual([
      { tab: "API Reference", openapi: "ledger-reference/openapi.json" },
    ]);
    expect(config.seo.metatags.canonical).toBe(DOCS_URL);
  });
});
