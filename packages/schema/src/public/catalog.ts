import { HttpApi, OpenApi } from "@effect/platform";
import { Context, Option } from "effect";
import type { AgentScope } from "../agents/agent-scopes";
import { PublicApi } from "./public-api";
import type { Risk } from "./risk";
import {
  AskFirst,
  Paginated,
  PersonOnly,
  RequiredRisk,
  RequiredScope,
  ResourceKind,
} from "./rpc";

export interface ObjectSchema {
  readonly properties?: Readonly<Record<string, unknown>>;
  readonly required?: readonly string[];
  readonly type: "object";
  readonly [key: string]: unknown;
}

export interface PublicOperation {
  readonly askFirst: boolean;
  readonly description: string;
  readonly inputSchema: ObjectSchema;
  readonly name: string;
  readonly outputSchema: ObjectSchema | undefined;
  readonly paginated: boolean;
  readonly path: string;
  readonly personOnly: boolean;
  readonly resource: string | null;
  readonly risk: Risk;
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

interface Annotations {
  readonly askFirst: boolean;
  readonly paginated: boolean;
  readonly personOnly: boolean;
  readonly resource: string | null;
  readonly risk: Risk;
  readonly scope: AgentScope | null;
}

const COMPONENT_REF = /#\/components\/schemas\//g;
const EMPTY_INPUT: ObjectSchema = { type: "object", properties: {} };

const once = <A>(make: () => A) => {
  let value: A | undefined;
  return () => {
    value ??= make();
    return value;
  };
};

const annotations = once(() => {
  const byPath = new Map<string, Annotations>();
  HttpApi.reflect(PublicApi, {
    onGroup: () => undefined,
    onEndpoint: ({ endpoint }) => {
      byPath.set(endpoint.path, {
        scope: Option.getOrNull(
          Context.getOption(endpoint.annotations, RequiredScope)
        ),
        risk: Context.unsafeGet(endpoint.annotations, RequiredRisk),
        askFirst: Context.getOrElse(
          endpoint.annotations,
          AskFirst,
          () => false
        ),
        personOnly: Context.getOrElse(
          endpoint.annotations,
          PersonOnly,
          () => false
        ),
        resource: Context.getOrElse(
          endpoint.annotations,
          ResourceKind,
          () => null
        ),
        paginated: Option.isSome(
          Context.getOption(endpoint.annotations, Paginated)
        ),
      });
    },
  });
  return byPath;
});

export const requiredScopes = once(
  (): ReadonlyMap<string, AgentScope | null> =>
    new Map([...annotations()].map(([path, { scope }]) => [path, scope]))
);

export const operationName = (path: string) =>
  path.replace("/v1/", "").replace(".", "_");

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

export const publicOperations = once((): readonly PublicOperation[] => {
  const spec = OpenApi.fromApi(PublicApi) as unknown as {
    readonly paths: Record<string, { readonly post?: Operation }>;
    readonly components: { readonly schemas: unknown };
  };
  return Object.entries(spec.paths).flatMap(([path, operations]) => {
    const operation = operations.post;
    const annotated = annotations().get(path);
    if (operation === undefined || annotated === undefined) {
      return [];
    }
    return [
      {
        ...annotated,
        name: operationName(path),
        path,
        title: operation.summary ?? operationName(path),
        description: operation.description ?? operation.summary ?? "",
        inputSchema: inputSchemaOf(operation, spec.components.schemas),
        outputSchema: outputSchemaOf(operation, spec.components.schemas),
      },
    ];
  });
});

const byName = once(
  (): ReadonlyMap<string, PublicOperation> =>
    new Map(publicOperations().map((operation) => [operation.name, operation]))
);

export const operationNamed = (name: string) =>
  Option.fromNullable(byName().get(name));

export const agentOperations = once((): readonly PublicOperation[] =>
  publicOperations().filter(({ personOnly }) => !personOnly)
);

export const operationsAt = (risk: Risk): readonly string[] =>
  agentOperations()
    .filter((operation) => operation.risk === risk)
    .map((operation) => operation.name);

export const personTools = once((): readonly string[] => [
  ...operationsAt("read"),
  ...operationsAt("inApp"),
]);

export const triggerTools = once((): readonly string[] => [
  ...operationsAt("read"),
  "messages_draft",
  "threads_draft_reply",
  "runs_report",
  "runs_artifact",
  "runs_ask",
]);
