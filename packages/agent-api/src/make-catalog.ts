import type { HttpApi, HttpApiGroup } from "@effect/platform";
import { Option } from "effect";
import { apiOperations } from "./api-operations";
import { endpointAnnotations, type ScopeReader } from "./endpoint-annotations";
import { once } from "./once";
import { operationName } from "./operation-name";
import type { Risk } from "./risk";

export interface CatalogOptions<Scope> {
  readonly base: string;
  readonly include?: (path: string) => boolean;
  readonly scope: ScopeReader<Scope>;
}

export const makeCatalog = <
  Scope,
  Id extends string,
  Groups extends HttpApiGroup.HttpApiGroup.Any,
  E,
  R,
>(
  api: HttpApi.HttpApi<Id, Groups, E, R>,
  { base, include, scope }: CatalogOptions<Scope>
) => {
  const annotations = once(() => endpointAnnotations(api, scope));
  const publicOperations = once(() => {
    const operations = apiOperations(api, annotations(), base);
    return include === undefined
      ? operations
      : operations.filter(({ path }) => include(path));
  });
  const byName = once(
    () =>
      new Map(
        publicOperations().map((operation) => [operation.name, operation])
      )
  );
  const agentOperations = once(() =>
    publicOperations().filter(({ personOnly }) => !personOnly)
  );
  const requiredScopes = once(
    (): ReadonlyMap<string, Scope> =>
      new Map([...annotations()].map(([path, found]) => [path, found.scope]))
  );
  return {
    agentOperations,
    publicOperations,
    requiredScopes,
    operationName: (path: string) => operationName(base, path),
    operationNamed: (name: string) => Option.fromNullable(byName().get(name)),
    operationsAt: (risk: Risk): readonly string[] =>
      agentOperations()
        .filter((operation) => operation.risk === risk)
        .map((operation) => operation.name),
  };
};
