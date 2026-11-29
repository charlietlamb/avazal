import {
  HttpApiEndpoint as Endpoint,
  type HttpApiEndpoint,
  type HttpApiGroup,
  OpenApi,
} from "@effect/platform";
import { Context, Schema } from "effect";
import type { AgentScope } from "../agents/agent-scopes";
import { InvalidCursor, PageRequest, pageFields } from "./page";

export class RequiredScope extends Context.Tag("@avazal/schema/RequiredScope")<
  RequiredScope,
  AgentScope | null
>() {}

export const Risk = Schema.Literal("read", "inApp", "outward").annotations({
  identifier: "Risk",
  description:
    "read changes nothing; inApp changes only Avazal; outward reaches people or systems outside Avazal.",
});
export type Risk = typeof Risk.Type;

export class RequiredRisk extends Context.Tag("@avazal/schema/RequiredRisk")<
  RequiredRisk,
  Risk
>() {}

export class AskFirst extends Context.Tag("@avazal/schema/AskFirst")<
  AskFirst,
  boolean
>() {}

export class PersonOnly extends Context.Tag("@avazal/schema/PersonOnly")<
  PersonOnly,
  boolean
>() {}

export class Paginated extends Context.Tag("@avazal/schema/Paginated")<
  Paginated,
  boolean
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
  readonly askFirst?: boolean;
  readonly description?: string;
  readonly personOnly?: boolean;
  readonly risk: Risk;
  readonly scope: AgentScope | null;
  readonly summary: string;
}

const PAGINATION_DOCS =
  "Returns one page of items. Pass nextCursor back as cursor until it is null.";

const describe = (docs: Docs, paginated = false) =>
  [
    docs.description,
    paginated ? PAGINATION_DOCS : undefined,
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
    .annotate(RequiredRisk, docs.risk)
    .annotate(AskFirst, docs.askFirst ?? false)
    .annotate(PersonOnly, docs.personOnly ?? false)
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

interface ListDocs<
  A,
  I,
  R,
  F extends Schema.Struct.Fields,
  X extends Schema.Struct.Fields,
> extends Docs {
  readonly extra?: X;
  readonly filters?: F;
  readonly item: Schema.Schema<A, I, R>;
}

type NoFields = Record<never, never>;

export const rpcList = <
  const R extends string,
  const A extends string,
  T,
  TI,
  TR,
  E,
  EI,
  ER,
  const F extends Schema.Struct.Fields = NoFields,
  const X extends Schema.Struct.Fields = NoFields,
>(
  resource: R,
  action: A,
  from: { readonly errorSchema: Schema.Schema<E, EI, ER> },
  docs: ListDocs<T, TI, TR, F, X>
) =>
  Endpoint.post(action, rpcPath(resource, action))
    .annotate(RequiredScope, docs.scope)
    .annotate(RequiredRisk, docs.risk)
    .annotate(AskFirst, docs.askFirst ?? false)
    .annotate(Paginated, true)
    .annotate(OpenApi.Summary, docs.summary)
    .annotate(OpenApi.Description, describe(docs, true))
    .setPayload(
      Schema.Struct({
        ...(docs.filters ?? ({} as F)),
        ...PageRequest.fields,
      })
    )
    .addSuccess(
      Schema.Struct({ ...(docs.extra ?? ({} as X)), ...pageFields(docs.item) })
    )
    .addError(from.errorSchema)
    .addError(InvalidCursor);
