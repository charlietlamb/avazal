import type { ObjectSchema } from "./object-schema";

interface JsonContent {
  readonly content?: {
    readonly "application/json"?: { readonly schema?: object };
  };
}

export interface OpenApiOperation {
  readonly description?: string;
  readonly requestBody?: JsonContent;
  readonly responses?: Record<string, JsonContent>;
  readonly summary?: string;
}

export type Definitions = Readonly<Record<string, unknown>>;

const COMPONENT_REF = /#\/components\/schemas\/([^"]+)/g;
const EMPTY_INPUT: ObjectSchema = { type: "object", properties: {} };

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

export const inputSchemaOf = (
  operation: OpenApiOperation,
  definitions: Definitions
) => {
  const schema = operation.requestBody?.content?.["application/json"]?.schema;
  return schema === undefined ? EMPTY_INPUT : standalone(schema, definitions);
};

export const outputSchemaOf = (
  operation: OpenApiOperation,
  definitions: Definitions
) => {
  const schema =
    operation.responses?.["200"]?.content?.["application/json"]?.schema;
  return schema !== undefined && "type" in schema && schema.type === "object"
    ? standalone(schema, definitions)
    : undefined;
};
