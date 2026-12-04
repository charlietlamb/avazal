import { HttpApi, type HttpApiGroup } from "@effect/platform";
import { Context, Option } from "effect";
import {
  AskFirst,
  AskFirstWhen,
  InAppWhen,
  Paginated,
  PersonOnly,
  RequiredRisk,
  ResourceKind,
} from "./operation-annotations";
import type { Risk } from "./risk";

export interface EndpointAnnotations<Scope> {
  readonly askFirst: boolean;
  readonly askFirstWhen: string | null;
  readonly inAppWhen: string | null;
  readonly paginated: boolean;
  readonly personOnly: boolean;
  readonly resource: string | null;
  readonly risk: Risk;
  readonly scope: Scope;
}

export type ScopeReader<Scope> = (annotations: Context.Context<never>) => Scope;

export const endpointAnnotations = <
  Scope,
  Id extends string,
  Groups extends HttpApiGroup.HttpApiGroup.Any,
  E,
  R,
>(
  api: HttpApi.HttpApi<Id, Groups, E, R>,
  scope: ScopeReader<Scope>
) => {
  const byPath = new Map<string, EndpointAnnotations<Scope>>();
  HttpApi.reflect(api, {
    onGroup: () => undefined,
    onEndpoint: ({ endpoint }) => {
      const { annotations } = endpoint;
      byPath.set(endpoint.path, {
        scope: scope(annotations),
        risk: Context.unsafeGet(annotations, RequiredRisk),
        askFirst: Context.getOrElse(annotations, AskFirst, () => false),
        askFirstWhen: Context.getOrElse(annotations, AskFirstWhen, () => null),
        inAppWhen: Context.getOrElse(annotations, InAppWhen, () => null),
        personOnly: Context.getOrElse(annotations, PersonOnly, () => false),
        resource: Context.getOrElse(annotations, ResourceKind, () => null),
        paginated: Option.isSome(Context.getOption(annotations, Paginated)),
      });
    },
  });
  return byPath;
};
