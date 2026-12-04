import { HttpApi, OpenApi } from "@effect/platform";
import type { Tool } from "@modelcontextprotocol/sdk/types.js";
import { Context, JSONSchema, Option, Schema, SchemaAST } from "effect";
import { LedgerApi } from "./ledger-api";
import { OperationRisk, TriggerAction } from "./rpc";

export const JSON_MIME = "application/json";

interface Operation {
  readonly pathFor: (
    args: Readonly<Record<string, unknown>>
  ) => string | undefined;
  readonly tool: Tool;
}

const toolSchema = (ast: SchemaAST.AST) => ({
  ...JSONSchema.make(Schema.make(ast), { target: "jsonSchema2020-12" }),
  type: "object" as const,
});

export const mcpCatalog = () => {
  const operations = new Map<string, Operation>();
  const triggers = new Map<
    string,
    { path: string; input: SchemaAST.AST; output: SchemaAST.AST }
  >();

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

      const action = Context.getOption(mergedAnnotations, TriggerAction);
      if (Option.isSome(action)) {
        triggers.set(action.value, {
          path: endpoint.path,
          input: input.ast,
          output: output.value,
        });
        return;
      }

      const risk = Context.unsafeGet(mergedAnnotations, OperationRisk);
      operations.set(endpoint.name, {
        pathFor: () => endpoint.path,
        tool: {
          name: endpoint.name,
          description: Context.unsafeGet(mergedAnnotations, OpenApi.Summary),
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

  const triggerBranches = [...triggers.values()];
  const first = triggerBranches[0];
  if (first !== undefined) {
    operations.set("triggers", {
      pathFor: ({ op }) =>
        typeof op === "string" ? triggers.get(op)?.path : undefined,
      tool: {
        name: "triggers",
        description:
          "List, create, update, or delete local trigger definitions. No actions are executed.",
        inputSchema: toolSchema(
          SchemaAST.Union.make(triggerBranches.map(({ input }) => input))
        ),
        outputSchema: toolSchema(
          SchemaAST.Union.make([
            ...new Set(triggerBranches.map(({ output }) => output)),
          ])
        ),
        annotations: { destructiveHint: true, openWorldHint: false },
      },
    });
  }
  return operations;
};
