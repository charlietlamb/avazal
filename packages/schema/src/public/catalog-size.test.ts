import { describe, expect, test } from "bun:test";
import { OpenApi } from "@effect/platform";
import { publicOperations } from "./catalog";
import { PublicApi } from "./public-api";

const SPEC_BUDGET = 400_000;
const TOOL_BUDGET = 45_000;

const FIX =
  "A large schema is probably inlined at every use. Give each schema over ~2 KB that recurs an identifier annotation, as RichText and PublicMessage have, so the spec references it from components and each MCP tool carries one copy in $defs.";

const sizeOf = (value: unknown) => Buffer.byteLength(JSON.stringify(value));

const toolSize = ({
  inputSchema,
  outputSchema,
}: ReturnType<typeof publicOperations>[number]) =>
  sizeOf(inputSchema) + sizeOf(outputSchema ?? {});

const refsIn = (schema: object) =>
  Array.from(
    JSON.stringify(schema).matchAll(/"\$ref":"#\/\$defs\/([^"]+)"/g),
    ([, name]) => name
  );

describe("public schema size", () => {
  test(`the public OpenAPI spec stays under ${SPEC_BUDGET} bytes`, () => {
    const spec = OpenApi.fromApi(PublicApi);
    const largest = Object.entries(spec.paths)
      .map(([path, item]) => `${path} ${sizeOf(item)}`)
      .toSorted((a, b) => Number(b.split(" ")[1]) - Number(a.split(" ")[1]))
      .slice(0, 5);
    expect(
      sizeOf(spec),
      `${FIX} Largest paths: ${largest.join(", ")}`
    ).toBeLessThanOrEqual(SPEC_BUDGET);
  });

  test(`every MCP tool's input and output schema stays under ${TOOL_BUDGET} bytes`, () => {
    const over = publicOperations()
      .filter((operation) => toolSize(operation) > TOOL_BUDGET)
      .map((operation) => `${operation.name} ${toolSize(operation)}`);
    expect(over, FIX).toEqual([]);
  });

  test("every MCP tool schema carries exactly the definitions it references", () => {
    for (const { name, inputSchema, outputSchema } of publicOperations()) {
      for (const schema of [inputSchema, outputSchema ?? {}]) {
        const { $defs = {}, ...root } = schema as {
          readonly $defs?: Readonly<Record<string, object>>;
        };
        const referenced = new Set([
          ...refsIn(root),
          ...Object.values($defs).flatMap(refsIn),
        ]);
        expect([...referenced].toSorted(), name).toEqual(
          Object.keys($defs).toSorted()
        );
      }
    }
  });
});
