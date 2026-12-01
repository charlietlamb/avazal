import {
  EFFECT_DEFAULT,
  isBarePrimitive,
} from "@avazal/schema/public/effect-defaults";

const ID_FIELD = /^ids?$|Ids?$/;
const CONSTRAINT_ONLY = /^an? /;
const REF = "#/components/schemas/";

type Node = Readonly<Record<string, unknown>>;
type FieldTest = (field: string, description: string | undefined) => boolean;

const isNode = (value: unknown): value is Node =>
  typeof value === "object" && value !== null;

const childrenOf = (node: Node): readonly Node[] =>
  Object.values(node).flatMap((value) =>
    (Array.isArray(value) ? value : [value]).filter(isNode)
  );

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
): readonly string[] => {
  const properties = isNode(node.properties) ? node.properties : {};
  const own = Object.entries(properties).flatMap(([field, schema]) =>
    isNode(schema) && failing(field, describedBy(schema, refs))
      ? [`${where} ${field}`]
      : []
  );
  return [
    ...own,
    ...childrenOf(node).flatMap((child) =>
      fieldsIn(child, refs, where, failing)
    ),
  ];
};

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

const defaultsIn = (value: unknown, path: string): readonly string[] => {
  if (!isNode(value)) {
    return [];
  }
  const own =
    typeof value.description === "string" &&
    EFFECT_DEFAULT.test(value.description)
      ? [`${path}: ${value.description}`]
      : [];
  return [
    ...own,
    ...Object.entries(value).flatMap(([key, child]) =>
      defaultsIn(child, path === "" ? key : `${path}.${key}`)
    ),
  ];
};

export const effectDefaultDescriptions = (spec: object) => defaultsIn(spec, "");

export const undescribedComponents = (spec: object) => {
  const { components } = spec as { components: { schemas: Node } };
  return Object.entries(components.schemas)
    .filter(([, schema]) => isBarePrimitive(schema))
    .map(([name]) => name)
    .toSorted();
};

const descriptionsIn = (value: unknown): readonly string[] =>
  isNode(value)
    ? [
        ...(typeof value.description === "string" ? [value.description] : []),
        ...childrenOf(value).flatMap(descriptionsIn),
      ]
    : [];

export const staleMentions = (
  spec: object,
  unknown: (text: string) => readonly string[]
) => [...new Set(descriptionsIn(spec).flatMap(unknown))].toSorted();
