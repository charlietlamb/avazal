import { HttpApi, OpenApi } from "@effect/platform";
import { Context, Option } from "effect";
import type { AgentScope } from "../agents/agent-scopes";
import { PublicApi } from "./public-api";
import { RequiredScope } from "./rpc";

export interface PublicOperation {
  readonly description: string;
  readonly inputSchema: Record<string, unknown>;
  readonly name: string;
  readonly path: string;
  readonly readOnly: boolean;
  readonly scope: AgentScope | null;
  readonly title: string;
}

interface Operation {
  readonly description?: string;
  readonly requestBody?: {
    readonly content?: {
      readonly "application/json"?: { readonly schema?: object };
    };
  };
  readonly summary?: string;
}

const COMPONENT_REF = /#\/components\/schemas\//g;
const EMPTY_INPUT = { type: "object", properties: {} };

const scopesOf = () => {
  const scopes = new Map<string, AgentScope | null>();
  HttpApi.reflect(PublicApi, {
    onGroup: () => undefined,
    onEndpoint: ({ endpoint }) => {
      scopes.set(
        endpoint.path,
        Option.getOrNull(Context.getOption(endpoint.annotations, RequiredScope))
      );
    },
  });
  return scopes;
};

export const REQUIRED_SCOPES: ReadonlyMap<string, AgentScope | null> =
  scopesOf();

export const operationName = (path: string) =>
  path.replace("/v1/", "").replace(".", "_");

const isReadOnly = (scope: AgentScope | null) =>
  scope === null || scope.endsWith(":read");

const inputSchemaOf = (operation: Operation, definitions: unknown) => {
  const schema = operation.requestBody?.content?.["application/json"]?.schema;
  if (schema === undefined) {
    return EMPTY_INPUT;
  }
  const inlined = JSON.parse(
    JSON.stringify(schema).replace(COMPONENT_REF, "#/$defs/")
  ) as Record<string, unknown>;
  return { ...inlined, $defs: definitions };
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
        readOnly: isReadOnly(scope),
      },
    ];
  });
};

export const PUBLIC_OPERATIONS = operationsOf();
