import { HttpApi, OpenApi } from "@effect/platform";
import { Context, Option } from "effect";
import type { AgentScope } from "../agents/agent-scopes";
import { PublicApi } from "./public-api";
import { Paginated, RequiredScope } from "./rpc";

export interface ObjectSchema {
  readonly properties?: Readonly<Record<string, unknown>>;
  readonly required?: readonly string[];
  readonly type: "object";
  readonly [key: string]: unknown;
}

export interface PublicOperation {
  readonly description: string;
  readonly inputSchema: ObjectSchema;
  readonly name: string;
  readonly outputSchema: ObjectSchema | undefined;
  readonly paginated: boolean;
  readonly path: string;
  readonly reachesPeople: boolean;
  readonly readOnly: boolean;
  readonly scope: AgentScope | null;
  readonly title: string;
}

interface JsonContent {
  readonly content?: {
    readonly "application/json"?: { readonly schema?: object };
  };
}

interface Operation {
  readonly description?: string;
  readonly requestBody?: JsonContent;
  readonly responses?: Record<string, JsonContent>;
  readonly summary?: string;
}

const COMPONENT_REF = /#\/components\/schemas\//g;
const EMPTY_INPUT: ObjectSchema = { type: "object", properties: {} };

const annotationsOf = () => {
  const scopes = new Map<string, AgentScope | null>();
  const paginated = new Set<string>();
  HttpApi.reflect(PublicApi, {
    onGroup: () => undefined,
    onEndpoint: ({ endpoint }) => {
      scopes.set(
        endpoint.path,
        Option.getOrNull(Context.getOption(endpoint.annotations, RequiredScope))
      );
      if (Option.isSome(Context.getOption(endpoint.annotations, Paginated))) {
        paginated.add(endpoint.path);
      }
    },
  });
  return { scopes, paginated };
};

const ANNOTATIONS = annotationsOf();

export const REQUIRED_SCOPES: ReadonlyMap<string, AgentScope | null> =
  ANNOTATIONS.scopes;

const REACHES_PEOPLE = new Set(["send", "reply", "start", "answer"]);

export const operationName = (path: string) =>
  path.replace("/v1/", "").replace(".", "_");

const isReadOnly = (scope: AgentScope | null) =>
  scope === null || scope.endsWith(":read");

const standalone = (schema: object, definitions: unknown): ObjectSchema => ({
  ...JSON.parse(JSON.stringify(schema).replace(COMPONENT_REF, "#/$defs/")),
  type: "object",
  $defs: definitions,
});

const inputSchemaOf = (operation: Operation, definitions: unknown) => {
  const schema = operation.requestBody?.content?.["application/json"]?.schema;
  return schema === undefined ? EMPTY_INPUT : standalone(schema, definitions);
};

/* MCP structured results must be objects, so only object responses get an output schema. */
const outputSchemaOf = (operation: Operation, definitions: unknown) => {
  const schema =
    operation.responses?.["200"]?.content?.["application/json"]?.schema;
  return schema !== undefined && "type" in schema && schema.type === "object"
    ? standalone(schema, definitions)
    : undefined;
};

const operationsOf = (): readonly PublicOperation[] => {
  const spec = OpenApi.fromApi(PublicApi) as unknown as {
    readonly paths: Record<string, { readonly post?: Operation }>;
    readonly components: { readonly schemas: unknown };
  };
  return Object.entries(spec.paths).flatMap(([path, operations]) => {
    const operation = operations.post;
    if (operation === undefined) {
      return [];
    }
    const scope = REQUIRED_SCOPES.get(path) ?? null;
    return [
      {
        name: operationName(path),
        path,
        scope,
        title: operation.summary ?? operationName(path),
        description: operation.description ?? operation.summary ?? "",
        inputSchema: inputSchemaOf(operation, spec.components.schemas),
        outputSchema: outputSchemaOf(operation, spec.components.schemas),
        paginated: ANNOTATIONS.paginated.has(path),
        readOnly: isReadOnly(scope),
        reachesPeople: REACHES_PEOPLE.has(path.split(".")[1] ?? ""),
      },
    ];
  });
};

export const PUBLIC_OPERATIONS = operationsOf();
