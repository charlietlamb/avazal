import { type HttpApi, type HttpApiGroup, OpenApi } from "@effect/platform";
import type { ApiOperation } from "./api-operation";
import type { EndpointAnnotations } from "./endpoint-annotations";
import { operationName } from "./operation-name";
import {
  type Definitions,
  inputSchemaOf,
  type OpenApiOperation,
  outputSchemaOf,
} from "./operation-schemas";

interface Spec {
  readonly components: { readonly schemas: Definitions };
  readonly paths: Record<string, { readonly post?: OpenApiOperation }>;
}

export const apiOperations = <
  Scope,
  Id extends string,
  Groups extends HttpApiGroup.HttpApiGroup.Any,
  E,
  R,
>(
  api: HttpApi.HttpApi<Id, Groups, E, R>,
  annotations: ReadonlyMap<string, EndpointAnnotations<Scope>>,
  base: string
): readonly ApiOperation<Scope>[] => {
  const spec = OpenApi.fromApi(api) as unknown as Spec;
  return Object.entries(spec.paths).flatMap(([path, operations]) => {
    const operation = operations.post;
    const annotated = annotations.get(path);
    if (operation === undefined || annotated === undefined) {
      return [];
    }
    const name = operationName(base, path);
    return [
      {
        ...annotated,
        name,
        path,
        title: operation.summary ?? name,
        description: operation.description ?? operation.summary ?? "",
        inputSchema: inputSchemaOf(operation, spec.components.schemas),
        outputSchema: outputSchemaOf(operation, spec.components.schemas),
      },
    ];
  });
};
