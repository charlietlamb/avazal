import type { OpenApi } from "@effect/platform";
import { makeWithDefs } from "@effect/platform/OpenApiJsonSchema";
import { ErrorResponseSchema } from "../api/api";
import { ServerError } from "../errors";

type JsonSchema = OpenApi.OpenApiSpecMediaType["schema"];

const COMPONENT_PREFIX = "#/components/schemas/";

const jsonError = (
  description: string,
  schema: JsonSchema
): OpenApi.OpenApiSpecResponse => ({
  description,
  content: { "application/json": { schema } },
});

const addCode = (
  schema: JsonSchema,
  definitions: Record<string, JsonSchema>,
  visited: Set<string>
): JsonSchema => {
  if ("$ref" in schema && schema.$ref.startsWith(COMPONENT_PREFIX)) {
    const name = schema.$ref.slice(COMPONENT_PREFIX.length);
    const target = definitions[name];
    if (target && !visited.has(name)) {
      visited.add(name);
      definitions[name] = addCode(target, definitions, visited);
    }
    return schema;
  }
  if ("anyOf" in schema && !("$id" in schema || "$comment" in schema)) {
    return {
      ...schema,
      anyOf: schema.anyOf.map((option) =>
        addCode(option, definitions, visited)
      ),
    };
  }
  if (!("properties" in schema)) {
    return schema;
  }

  const { _tag: tag, message, code } = schema.properties;
  if (!(tag && message) || code) {
    return schema;
  }
  return {
    ...schema,
    properties: { ...schema.properties, code: tag },
    required: schema.required.includes("message")
      ? [...schema.required, "code"]
      : schema.required,
  };
};

export const withPublicErrorCodes = (spec: OpenApi.OpenAPISpec) => {
  const definitions = spec.components.schemas;
  const visited = new Set<string>();
  const serverError = makeWithDefs(
    ServerError.annotations({ identifier: "ServerError" }),
    { defs: definitions }
  );
  const serverBusy = makeWithDefs(ErrorResponseSchema, { defs: definitions });

  for (const operation of Object.values(spec.paths).flatMap((item) => [
    item.post,
    item.get,
  ])) {
    if (!operation) {
      continue;
    }
    operation.responses[500] ??= jsonError(
      "Unexpected server error",
      serverError
    );
    operation.responses[503] ??= jsonError("Service unavailable", {
      anyOf: [serverError, serverBusy],
    });
    for (const [status, response] of Object.entries(operation.responses)) {
      const json = response.content?.["application/json"];
      if (Number(status) >= 400 && json) {
        json.schema = addCode(json.schema, definitions, visited);
      }
    }
  }
  return spec;
};
