import { HttpApi, OpenApi } from "@effect/platform";
import { Context, Option } from "effect";
import type { ScopeRule } from "../agents/agent-scopes";
import { operationOf } from "./endpoints";
import { PublicApi } from "./public-api";
import type { Risk } from "./risk";
import {
  AskFirst,
  AskFirstWhen,
  InAppWhen,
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
  readonly askFirstWhen: string | null;
  readonly description: string;
  readonly inAppWhen: string | null;
  readonly inputSchema: ObjectSchema;
  readonly name: string;
  readonly outputSchema: ObjectSchema | undefined;
  readonly paginated: boolean;
  readonly path: string;
  readonly personOnly: boolean;
  readonly resource: string | null;
  readonly risk: Risk;
  readonly scope: ScopeRule;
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
  readonly askFirstWhen: string | null;
  readonly inAppWhen: string | null;
  readonly paginated: boolean;
  readonly personOnly: boolean;
  readonly resource: string | null;
  readonly risk: Risk;
  readonly scope: ScopeRule;
}

type Definitions = Readonly<Record<string, unknown>>;

const COMPONENT_REF = /#\/components\/schemas\/([^"]+)/g;
const EMPTY_INPUT: ObjectSchema = { type: "object", properties: {} };

export const once = <A>(make: () => A) => {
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
        askFirstWhen: Context.getOrElse(
          endpoint.annotations,
          AskFirstWhen,
          () => null
        ),
        inAppWhen: Context.getOrElse(
          endpoint.annotations,
          InAppWhen,
          () => null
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
  (): ReadonlyMap<string, ScopeRule> =>
    new Map([...annotations()].map(([path, { scope }]) => [path, scope]))
);

export const operationName = (path: string) =>
  operationOf(path).replace(".", "_");

const referencesIn = (schema: unknown) =>
  Array.from(
    JSON.stringify(schema).matchAll(COMPONENT_REF),
    ([, name]) => name
  );

const definitionsReachedFrom = (schema: object, definitions: Definitions) => {
  const reached = new Set<string>();
  const pending = referencesIn(schema);
  for (const name of pending) {
    if (name !== undefined && !reached.has(name)) {
      reached.add(name);
      pending.push(...referencesIn(definitions[name]));
    }
  }
  return [...reached].toSorted().map((name) => [name, definitions[name]]);
};

const standalone = (schema: object, definitions: Definitions): ObjectSchema => {
  const reached = definitionsReachedFrom(schema, definitions);
  const json = JSON.stringify({
    ...schema,
    type: "object",
    ...(reached.length === 0 ? {} : { $defs: Object.fromEntries(reached) }),
  });
  return JSON.parse(
    json.replace(COMPONENT_REF, (_, name: string) => `#/$defs/${name}`)
  );
};

const inputSchemaOf = (operation: Operation, definitions: Definitions) => {
  const schema = operation.requestBody?.content?.["application/json"]?.schema;
  return schema === undefined ? EMPTY_INPUT : standalone(schema, definitions);
};

/* MCP structured results must be objects, so only object responses get an output schema. */
const outputSchemaOf = (operation: Operation, definitions: Definitions) => {
  const schema =
    operation.responses?.["200"]?.content?.["application/json"]?.schema;
  return schema !== undefined && "type" in schema && schema.type === "object"
    ? standalone(schema, definitions)
    : undefined;
};

export const publicOperations = once((): readonly PublicOperation[] => {
  const spec = OpenApi.fromApi(PublicApi) as unknown as {
    readonly paths: Record<string, { readonly post?: Operation }>;
    readonly components: { readonly schemas: Definitions };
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
  "messages_create",
  "runs_update",
  "runs_ask",
  "artifacts_create",
]);

export const asksFirst = (
  operation: Pick<PublicOperation, "askFirst" | "askFirstWhen">,
  input: Readonly<Record<string, unknown>>
) =>
  operation.askFirst ||
  (operation.askFirstWhen !== null &&
    input[operation.askFirstWhen] !== undefined);

/* An operation runs at its declared risk, except that its inAppWhen field, when true, keeps it inside Avazal. */
export const riskOf = (
  operation: Pick<PublicOperation, "risk" | "inAppWhen">,
  input: Readonly<Record<string, unknown>>
): Risk =>
  operation.inAppWhen !== null && input[operation.inAppWhen] === true
    ? "inApp"
    : operation.risk;
