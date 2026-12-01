import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { DOCS_URL } from "@avazal/schema/public/docs";
import {
  effectDefaultDescriptions,
  staleMentions,
  undescribedComponents,
  undescribedIds,
} from "./descriptions";
import { REGENERATE } from "./markdown";
import {
  handWrittenProblems,
  problemsIn,
  unguidedOperations,
  unknownOperations,
} from "./mentions";
import { DOCS_ROOT, docsFiles } from "./reference";
import { specOf } from "./spec";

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

  test("every public operation is covered by a guide", async () => {
    expect(await unguidedOperations(join(DOCS_ROOT, "guides"))).toEqual([]);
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

describe("API reference descriptions", () => {
  const spec = specOf();

  test("every id field says what it is and where it comes from", () => {
    expect(undescribedIds(spec)).toEqual([]);
  });

  test("no field keeps an Effect default such as a template literal", () => {
    expect(effectDefaultDescriptions(spec)).toEqual([]);
  });

  test("a placeholder description is reported", () => {
    const placeholder = {
      paths: {},
      components: {
        schemas: {
          Ref: {
            properties: {
              id: { type: "string", description: "a template literal" },
              note: { type: "string", description: "a string" },
            },
          },
          Target: {
            anyOf: [
              {
                properties: {
                  tags: {
                    items: { description: "a string that will be trimmed" },
                  },
                  who: { allOf: [{ description: "a non empty string" }] },
                },
              },
            ],
          },
          Int: { type: "integer", description: "an integer" },
        },
      },
    };
    expect(undescribedIds(placeholder)).toEqual(["Ref id"]);
    expect(effectDefaultDescriptions(placeholder)).toEqual([
      "components.schemas.Ref.properties.id: a template literal",
      "components.schemas.Ref.properties.note: a string",
      "components.schemas.Target.anyOf.0.properties.tags.items: a string that will be trimmed",
      "components.schemas.Target.anyOf.0.properties.who.allOf.0: a non empty string",
      "components.schemas.Int: an integer",
    ]);
  });

  test("descriptions name only real operations", () => {
    expect(staleMentions(spec, unknownOperations)).toEqual([]);
  });

  test("every standalone primitive component has a real description", () => {
    expect(undescribedComponents(spec)).toEqual([]);
  });

  test("an undescribed primitive component is reported, an object or enum is not", () => {
    expect(
      undescribedComponents({
        components: {
          schemas: {
            NonNegativeInt: { type: "integer", minimum: 0 },
            Note: { type: "string", description: "A note on the task." },
            Kind: { type: "string", enum: ["a", "b"] },
            Task: { type: "object", properties: {} },
          },
        },
      })
    ).toEqual(["NonNegativeInt"]);
  });

  test("the public spec inlines primitives Effect names without a description", () => {
    const { schemas } = (spec as { components: { schemas: object } })
      .components;
    for (const name of ["Int", "NonNegativeInt", "NonNegative"]) {
      expect(Object.keys(schemas)).not.toContain(name);
    }
    expect(JSON.stringify(spec)).not.toContain(
      '"$ref":"#/components/schemas/NonNegativeInt"'
    );
  });
});
