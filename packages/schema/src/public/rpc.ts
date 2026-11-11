import {
  HttpApiEndpoint as Endpoint,
  type HttpApiEndpoint,
  type HttpApiGroup,
  OpenApi,
} from "@effect/platform";
import { Context, type Schema } from "effect";
import type { AgentScope } from "../agents/agent-scopes";

export class RequiredScope extends Context.Tag("@avazal/schema/RequiredScope")<
  RequiredScope,
  AgentScope | null
>() {}

export const rpcPath = <R extends string, A extends string>(
  resource: R,
  action: A
) => `/v1/${resource}.${action}` as const;

export const endpointOf = <
  G extends HttpApiGroup.HttpApiGroup.Any,
  N extends HttpApiEndpoint.HttpApiEndpoint.Name<
    HttpApiGroup.HttpApiGroup.Endpoints<G>
  >,
>(
  group: G,
  name: N
) =>
  (group as unknown as HttpApiGroup.HttpApiGroup.AnyWithProps).endpoints[
    name
  ] as unknown as HttpApiEndpoint.HttpApiEndpoint.WithName<
    HttpApiGroup.HttpApiGroup.Endpoints<G>,
    N
  >;

interface Docs {
  readonly description?: string;
  readonly scope: AgentScope | null;
  readonly summary: string;
}

const describe = (docs: Docs) =>
  [
    docs.description,
    docs.scope === null
      ? "Any valid credential may call this."
      : `Requires the \`${docs.scope}\` scope.`,
  ]
    .filter(Boolean)
    .join("\n\n");

export const rpc = <const R extends string, const A extends string>(
  resource: R,
  action: A,
  docs: Docs
) =>
  Endpoint.post(action, rpcPath(resource, action))
    .annotate(RequiredScope, docs.scope)
    .annotate(OpenApi.Summary, docs.summary)
    .annotate(OpenApi.Description, describe(docs));

export const rpcFrom = <
  const R extends string,
  const A extends string,
  S,
  SI,
  SR,
  E,
  EI,
  ER,
>(
  resource: R,
  action: A,
  from: {
    readonly successSchema: Schema.Schema<S, SI, SR>;
    readonly errorSchema: Schema.Schema<E, EI, ER>;
  },
  docs: Docs
) =>
  rpc(resource, action, docs)
    .addSuccess(from.successSchema)
    .addError(from.errorSchema);
