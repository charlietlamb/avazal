const ID_FIELD = /^ids?$|Ids?$/;
const CONSTRAINT_ONLY = /^an? /;
const EFFECT_DEFAULT =
  /^an? (string|template literal|number|integer|boolean|non empty string|positive number|finite number|Universally Unique Identifier)$/;
const REF = "#/components/schemas/";

type Node = Readonly<Record<string, unknown>>;
type FieldTest = (field: string, description: string | undefined) => boolean;

const isNode = (value: unknown): value is Node =>
  typeof value === "object" && value !== null;

const childrenOf = (node: Node): readonly Node[] =>
  Object.values(node).flatMap((value) =>
    (Array.isArray(value) ? value : [value]).filter(isNode)
  );

const describedBy = (
  node: Node,
  components: Node | undefined
): string | undefined => {
  if (typeof node.description === "string") {
    return node.description;
  }
  if (components !== undefined && typeof node.$ref === "string") {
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
  refs: Node | undefined,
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

const fieldsWhere = (spec: object, followRefs: boolean, failing: FieldTest) => {
  const { components, paths } = spec as {
    components: { schemas: Node };
    paths: Record<string, Node>;
  };
  const refs = followRefs ? components.schemas : undefined;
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
    true,
    (field, description) =>
      ID_FIELD.test(field) &&
      (description === undefined || CONSTRAINT_ONLY.test(description))
  );

export const effectDefaultDescriptions = (spec: object) =>
  fieldsWhere(
    spec,
    false,
    (_field, description) =>
      description !== undefined && EFFECT_DEFAULT.test(description)
  );
