import {
  HttpApiEndpoint as Endpoint,
  type HttpApiEndpoint,
  type HttpApiGroup,
  OpenApi,
} from "@effect/platform";
import { Context, Schema } from "effect";
import { isTargetScope, type ScopeRule } from "../agents/agent-scopes";
import { ScopeRequired } from "./agent-authentication";
import { InvalidId, Unsupported } from "./errors";
import { InvalidCursor, PageRequest, pageFields } from "./page";
import type { Risk } from "./risk";

export class RequiredScope extends Context.Tag("@avazal/schema/RequiredScope")<
  RequiredScope,
  ScopeRule
>() {}

export class RequiredRisk extends Context.Tag("@avazal/schema/RequiredRisk")<
  RequiredRisk,
  Risk
>() {}

export class AskFirst extends Context.Tag("@avazal/schema/AskFirst")<
  AskFirst,
  boolean
>() {}

export class AskFirstWhen extends Context.Tag("@avazal/schema/AskFirstWhen")<
  AskFirstWhen,
  string | null
>() {}

/* The boolean input field that, when true, keeps an outward operation inside Avazal, such as messages.create with draft. */
export class InAppWhen extends Context.Tag("@avazal/schema/InAppWhen")<
  InAppWhen,
  string | null
>() {}

export class PersonOnly extends Context.Tag("@avazal/schema/PersonOnly")<
  PersonOnly,
  boolean
>() {}

export class ResourceKind extends Context.Tag("@avazal/schema/ResourceKind")<
  ResourceKind,
  string | null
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
  readonly askFirstWhen?: string;
  readonly description?: string;
  readonly inAppWhen?: string;
  readonly personOnly?: boolean;
  readonly resource?: string;
  readonly risk: Risk;
  readonly scope: ScopeRule;
  readonly summary: string;
}

const PAGINATION_DOCS =
  "Returns one page of items. Pass nextCursor back as cursor until it is null.";

const scopeDocs = (scope: ScopeRule) => {
  if (scope === null) {
    return "Any valid credential may call this.";
  }
  return isTargetScope(scope)
    ? `Requires the ${scope.access} scope of the target's concept: ${scope.concepts.map((concept) => `\`${concept}:${scope.access}\``).join(", ")}.`
    : `Requires the \`${scope}\` scope.`;
};

const describe = (docs: Docs, paginated: boolean) =>
  [
    docs.description,
    paginated ? PAGINATION_DOCS : undefined,
    scopeDocs(docs.scope),
  ]
    .filter(Boolean)
    .join("\n\n");

const operation = <const R extends string, const A extends string>(
  resource: R,
  action: A,
  docs: Docs,
  paginated: boolean
) =>
  Endpoint.post(action, rpcPath(resource, action))
    .annotate(RequiredScope, docs.scope)
    .annotate(RequiredRisk, docs.risk)
    .annotate(AskFirst, docs.askFirst ?? false)
    .annotate(AskFirstWhen, docs.askFirstWhen ?? null)
    .annotate(InAppWhen, docs.inAppWhen ?? null)
    .annotate(PersonOnly, docs.personOnly ?? false)
    .annotate(ResourceKind, docs.resource ?? null)
    .annotate(OpenApi.Summary, docs.summary)
    .annotate(OpenApi.Description, describe(docs, paginated))
    .addError(InvalidId)
    .addError(Unsupported)
    .addError(ScopeRequired);

export const rpc = <const R extends string, const A extends string>(
  resource: R,
  action: A,
  docs: Docs
) => operation(resource, action, docs, false);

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
  const F extends Schema.Struct.Fields = NoFields,
  const X extends Schema.Struct.Fields = NoFields,
>(
  resource: R,
  action: A,
  docs: ListDocs<T, TI, TR, F, X>
) =>
  operation(resource, action, docs, true)
    .annotate(Paginated, true)
    .setPayload(
      Schema.Struct({
        ...(docs.filters ?? ({} as F)),
        ...PageRequest.fields,
      })
    )
    .addSuccess(
      Schema.Struct({ ...(docs.extra ?? ({} as X)), ...pageFields(docs.item) })
    )
    .addError(InvalidCursor);
