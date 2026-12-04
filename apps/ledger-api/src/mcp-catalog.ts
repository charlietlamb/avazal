import { HttpApi, OpenApi } from "@effect/platform";
import type { Tool } from "@modelcontextprotocol/sdk/types.js";
import { Context, JSONSchema, Option, Schema } from "effect";
import { LedgerApi, OperationRisk } from "./ledger-api";

export const JSON_MIME = "application/json";

interface Operation {
  readonly path: string;
  readonly tool: Tool;
}

const toolSchema = (ast: Schema.Schema.AnyNoContext["ast"]) => ({
  ...JSONSchema.make(Schema.make(ast), { target: "jsonSchema2019-09" }),
  type: "object" as const,
});

export const mcpCatalog = () => {
  const operations = new Map<string, Operation>();
  HttpApi.reflect(LedgerApi, {
    onGroup: () => undefined,
    onEndpoint: ({ endpoint, mergedAnnotations, payloads, successes }) => {
      const input = payloads.get(JSON_MIME);
      const output = successes.get(200)?.ast;
      if (
        input === undefined ||
        output === undefined ||
        Option.isNone(output)
      ) {
        throw new Error(`Missing JSON contract for ${endpoint.name}`);
      }
      const risk = Context.get(mergedAnnotations, OperationRisk);
      operations.set(endpoint.name, {
        path: endpoint.path,
        tool: {
          name: endpoint.name,
          description: Context.get(mergedAnnotations, OpenApi.Summary),
          inputSchema: toolSchema(input.ast),
          outputSchema: toolSchema(output.value),
          annotations: {
            readOnlyHint: risk === "read",
            destructiveHint: risk === "delete",
            openWorldHint: false,
          },
        },
      });
    },
  });
  return operations;
};
