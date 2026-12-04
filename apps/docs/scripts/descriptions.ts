import { EFFECT_DEFAULT } from "@avazal/schema/public/effect-defaults";

const ID_FIELD = /^ids?$|Ids?$/;
const CONSTRAINT_ONLY = /^an? /;
const REF = "#/components/schemas/";

type Node = Readonly<Record<string, unknown>>;
type FieldTest = (field: string, description: string | undefined) => boolean;

const isNode = (value: unknown): value is Node =>
  typeof value === "object" && value !== null;

function* schemaNodes(value: unknown, path = ""): Generator<[Node, string]> {
  if (isNode(value)) {
    yield [value, path];
    for (const [key, child] of Object.entries(value)) {
      yield* schemaNodes(child, path === "" ? key : `${path}.${key}`);
    }
  }
}

const describedBy = (node: Node, components: Node): string | undefined => {
  if (typeof node.description === "string") {
    return node.description;
  }
  if (typeof node.$ref === "string") {
    const target = components[node.$ref.replace(REF, "")];
    return isNode(target) ? describedBy(target, components) : undefined;
  }
  const parts = [
    ...(Array.isArray(node.anyOf) ? node.anyOf : []),
    ...(Array.isArray(node.allOf) ? node.allOf : []),
    ...(isNode(node.items) ? [node.items] : []),
  ].filter(isNode);
  return parts
    .map((part) => describedBy(part, components))
    .find((text) => text !== undefined);
};

const fieldsIn = (
  node: Node,
  refs: Node,
  where: string,
  failing: FieldTest
): readonly string[] =>
  Array.from(schemaNodes(node)).flatMap(([{ properties }]) =>
    isNode(properties)
      ? Object.entries(properties).flatMap(([field, schema]) =>
          isNode(schema) && failing(field, describedBy(schema, refs))
            ? [`${where} ${field}`]
            : []
        )
      : []
  );

const fieldsWhere = (spec: object, failing: FieldTest) => {
  const { components, paths } = spec as {
    components: { schemas: Node };
    paths: Record<string, Node>;
  };
  const refs = components.schemas;
  const found = [
    ...Object.entries(paths).flatMap(([path, item]) =>
      fieldsIn(item, refs, path, failing)
    ),
    ...Object.entries(components.schemas).flatMap(([name, schema]) =>
      isNode(schema) ? fieldsIn(schema, refs, name, failing) : []
    ),
  ];
  return [...new Set(found)].toSorted();
};

export const undescribedIds = (spec: object) =>
  fieldsWhere(
    spec,
    (field, description) =>
      ID_FIELD.test(field) &&
      (description === undefined || CONSTRAINT_ONLY.test(description))
  );

export const effectDefaultDescriptions = (spec: object) =>
  Array.from(schemaNodes(spec)).flatMap(([{ description }, path]) =>
    typeof description === "string" && EFFECT_DEFAULT.test(description)
      ? [`${path}: ${description}`]
      : []
  );

export const staleMentions = (
  spec: object,
  unknown: (text: string) => readonly string[]
) =>
  [
    ...new Set(
      Array.from(schemaNodes(spec)).flatMap(([{ description }]) =>
        typeof description === "string" ? unknown(description) : []
      )
    ),
  ].toSorted();
