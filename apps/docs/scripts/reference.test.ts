import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { DOCS_URL } from "@avazal/schema/public/docs";
import { REGENERATE } from "./markdown";
import { handWrittenProblems, problemsIn } from "./mentions";
import { DOCS_ROOT, docsFiles } from "./reference";

const committed = (path: string) => readFile(path, "utf8").catch(() => "");

describe("generated docs", () => {
  for (const file of docsFiles()) {
    const name = relative(DOCS_ROOT, file.path);
    test(`${name} matches the code`, async () => {
      const current = await committed(file.path);
      if (current !== file.content) {
        throw new Error(
          `${name} is stale. Run \`${REGENERATE}\` and commit the result.`
        );
      }
      expect(current).toBe(file.content);
    });
  }
});

describe("hand-written docs", () => {
  test("name only real operations and restate no facts from code", async () => {
    const generated = docsFiles().map((file) => file.path);
    expect(await handWrittenProblems(DOCS_ROOT, generated)).toEqual([]);
  });

  test("an unknown tool or operation is reported", () => {
    expect(problemsIn("Call `messages_explode`, then `me.get`.")).toEqual([
      "unknown operation or tool messages_explode",
    ]);
  });

  test("the site's canonical URL is the docs URL", async () => {
    const config = JSON.parse(
      await readFile(join(DOCS_ROOT, "docs.json"), "utf8")
    );
    expect(config.seo.metatags.canonical).toBe(DOCS_URL);
  });
});
