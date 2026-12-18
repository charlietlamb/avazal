import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { DOCS_URL, MCP_GUIDE_PATH } from "@avazal/schema/public/docs";
import { Glob } from "bun";
import { DOCS_ROOT, docsFiles } from "./reference";

describe("published docs", () => {
  for (const file of docsFiles()) {
    const name = relative(DOCS_ROOT, file.path);
    test(`${name} matches the code`, async () => {
      expect(await readFile(file.path, "utf8")).toBe(file.content);
    });
  }

  test("publishes the MCP guide and redirects older discovery links", async () => {
    const config = await Bun.file(join(DOCS_ROOT, "docs.json")).json();
    const guide = MCP_GUIDE_PATH.slice(1);
    expect(config.navigation.tabs[0].groups).toContainEqual({
      group: "MCP",
      pages: [guide],
    });
    expect(await Bun.file(join(DOCS_ROOT, `${guide}.mdx`)).exists()).toBe(true);
    expect(config.redirects).toEqual(
      expect.arrayContaining(
        ["/connect", "/mcp-tools", "/ledger-mcp"].map((source) => ({
          source,
          destination: MCP_GUIDE_PATH,
        }))
      )
    );
  });

  test("API Reference publishes only the generated Ledger spec", async () => {
    const config = JSON.parse(
      await readFile(join(DOCS_ROOT, "docs.json"), "utf8")
    );
    const specs = Array.from(new Glob("*/openapi.json").scanSync(DOCS_ROOT));
    expect(specs).toEqual(["api-reference/openapi.json"]);
    expect(config.api.openapi).toBeUndefined();
    expect(
      config.navigation.tabs.map((tab: { tab: string }) => tab.tab)
    ).toEqual(["Guides", "API reference"]);
    expect(
      config.navigation.tabs
        .filter((tab: { openapi?: string }) => tab.openapi)
        .map(({ tab, openapi }: { tab: string; openapi: string }) => ({
          tab,
          openapi,
        }))
    ).toEqual([
      { tab: "API reference", openapi: "api-reference/openapi.json" },
    ]);
    expect(config.seo.metatags.canonical).toBe(DOCS_URL);
  });
});
