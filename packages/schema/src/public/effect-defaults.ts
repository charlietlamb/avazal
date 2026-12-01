export const EFFECT_DEFAULT =
  /^an? (string|template literal|(non-negative |positive |negative )?(number|integer)|boolean|non empty string|string that will be trimmed|string with no leading or trailing whitespace|(string|object) to be decoded into an? .+)$/;

const PRIMITIVE_TYPES = new Set(["string", "number", "integer", "boolean"]);
const COMPONENT_REF = "#/components/schemas/";

type Node = Record<string, unknown>;

const isNode = (value: unknown): value is Node =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const isBarePrimitive = (schema: unknown) =>
  isNode(schema) &&
  PRIMITIVE_TYPES.has(schema.type as string) &&
  schema.enum === undefined &&
  typeof schema.description !== "string";

const transform = (
  value: unknown,
  visit: (node: Node) => Node | undefined
): unknown => {
  if (Array.isArray(value)) {
    return value.map((child) => transform(child, visit));
  }
  if (!isNode(value)) {
    return value;
  }
  const node = visit(value) ?? value;
  return Object.fromEntries(
    Object.entries(node).map(([key, child]) => [key, transform(child, visit)])
  );
};

const withoutDefaults = (value: unknown) =>
  transform(value, (node) =>
    typeof node.description === "string" &&
    EFFECT_DEFAULT.test(node.description)
      ? Object.fromEntries(
          Object.entries(node).filter(([key]) => key !== "description")
        )
      : undefined
  );

const withPrimitivesInlined = (spec: Node) => {
  const components = isNode(spec.components) ? spec.components : {};
  const schemas = isNode(components.schemas) ? components.schemas : {};
  const inlined = new Map<string, Node>(
    Object.entries(schemas).flatMap(([name, schema]) => {
      if (!isBarePrimitive(schema)) {
        return [];
      }
      const { title: _title, ...body } = schema as Node;
      return [[`${COMPONENT_REF}${name}`, body] as [string, Node]];
    })
  );
  const kept = Object.fromEntries(
    Object.entries(schemas).filter(
      ([name]) => !inlined.has(`${COMPONENT_REF}${name}`)
    )
  );
  return transform(
    { ...spec, components: { ...components, schemas: kept } },
    (node) => {
      const body =
        typeof node.$ref === "string" ? inlined.get(node.$ref) : undefined;
      if (body === undefined) {
        return;
      }
      const { $ref: _ref, ...rest } = node;
      return { ...body, ...rest };
    }
  );
};

export const withoutEffectDefaults = (spec: Record<string, unknown>) =>
  withPrimitivesInlined(withoutDefaults(spec) as Node) as Record<
    string,
    unknown
  >;
