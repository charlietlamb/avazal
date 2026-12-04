import { LedgerApi, OperationRisk, TriggerAction } from "@avazal/ledger/api";
import { HttpApi, OpenApi } from "@effect/platform";
import type { Tool } from "@modelcontextprotocol/sdk/types.js";
import { Context, Option } from "effect";

export const JSON_MIME = "application/json";

interface Operation {
  readonly pathFor: (
    args: Readonly<Record<string, unknown>>
  ) => string | undefined;
  readonly tool: Tool;
}

const componentRef = /"#\/components\/schemas\/([^"]+)"/g;

const toolSchema = (
  schema: object,
  components: OpenApi.OpenAPIComponents["schemas"]
): Tool["inputSchema"] => {
  const definitions = new Map<string, unknown>();
  const standalone = (value: object): unknown =>
    JSON.parse(
      JSON.stringify(value).replace(componentRef, (_, key: string) => {
        if (!definitions.has(key)) {
          const definition = components[key];
          if (definition === undefined) {
            throw new Error(`Missing schema component: ${key}`);
          }
          definitions.set(key, undefined);
          definitions.set(key, standalone(definition));
        }
        return JSON.stringify(`#/$defs/${key}`);
      })
    );

  const body = standalone({ ...schema, type: "object" }) as Tool["inputSchema"];
  return definitions.size > 0
    ? { ...body, $defs: Object.fromEntries(definitions) }
    : body;
};

export const mcpCatalog = () => {
  const operations = new Map<string, Operation>();
  const triggers = new Map<
    string,
    { path: string; input: object; output: object }
  >();
  const spec = OpenApi.fromApi(LedgerApi);
  const schema = (value: object) => toolSchema(value, spec.components.schemas);

  HttpApi.reflect(LedgerApi, {
    onGroup: () => undefined,
    onEndpoint: ({ endpoint, mergedAnnotations }) => {
      const operation = spec.paths[endpoint.path]?.post;
      const input = operation?.requestBody?.content[JSON_MIME]?.schema;
      const output = operation?.responses[200]?.content?.[JSON_MIME]?.schema;
      if (
        operation === undefined ||
        input === undefined ||
        output === undefined
      ) {
        throw new Error(`Missing JSON contract for ${endpoint.name}`);
      }

      const action = Context.getOption(mergedAnnotations, TriggerAction);
      if (Option.isSome(action)) {
        triggers.set(action.value, { path: endpoint.path, input, output });
        return;
      }

      const risk = Context.unsafeGet(mergedAnnotations, OperationRisk);
      operations.set(endpoint.name, {
        pathFor: () => endpoint.path,
        tool: {
          name: endpoint.name,
          description: operation.summary,
          inputSchema: schema(input),
          outputSchema: schema(output),
          annotations: {
            readOnlyHint: risk === "read",
            destructiveHint: risk === "delete",
            openWorldHint: false,
          },
        },
      });
    },
  });

  const branches = [...triggers.values()];
  const first = branches[0];
  if (first !== undefined) {
    operations.set("triggers", {
      pathFor: ({ op }) =>
        typeof op === "string" ? triggers.get(op)?.path : undefined,
      tool: {
        name: "triggers",
        description:
          "List, create, update, or delete local trigger definitions. No actions are executed.",
        inputSchema: schema({ anyOf: branches.map(({ input }) => input) }),
        outputSchema: schema(first.output),
        annotations: { destructiveHint: true, openWorldHint: false },
      },
    });
  }
  return operations;
};
