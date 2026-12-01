export type Json = Record<string, unknown>;

const REF = /"\$ref":"#\/\$defs\/([^"]+)"/g;
const INLINE_BELOW = 120;
const CONSTRAINT_ONLY = /^an? /;
const TRIMMED = "^\\S[\\s\\S]*\\S$|^\\S$|^$";
const ANY_TAIL = /\[\\s\\S\]\*\?\$$/;
const SCHEMA_MAPS = new Set(["properties", "$defs"]);

export const isJson = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const refName = (node: Json) =>
  typeof node.$ref === "string" ? node.$ref.split("/").at(-1) : undefined;

const transform = (value: unknown, visit: (node: Json) => Json): unknown => {
  if (Array.isArray(value)) {
    return value.map((child) => transform(child, visit));
  }
  if (!isJson(value)) {
    return value;
  }
  return Object.fromEntries(
    Object.entries(visit(value)).map(([key, child]) => [
      key,
      SCHEMA_MAPS.has(key) && isJson(child)
        ? Object.fromEntries(
            Object.entries(child).map(([name, schema]) => [
              name,
              transform(schema, visit),
            ])
          )
        : transform(child, visit),
    ])
  );
};

const isBareType = (node: Json) =>
  Object.keys(node).length === 1 && typeof node.type === "string";

/* Nested unions flatten, and a union of bare types becomes one type list, as in {"type":["string","null"]}. */
const unionOf = (variants: readonly unknown[]): Json => {
  const flat = variants
    .filter(isJson)
    .flatMap((variant) =>
      Object.keys(variant).length === 1 && Array.isArray(variant.anyOf)
        ? variant.anyOf.filter(isJson)
        : [variant]
    );
  return flat.every(isBareType)
    ? { type: flat.map(({ type }) => type) }
    : { anyOf: mergeTags(flat) };
};

const tagsOf = (variant: Json) => {
  const tag = isJson(variant.properties) ? variant.properties._tag : undefined;
  if (!isJson(tag)) {
    return;
  }
  if (tag.const !== undefined) {
    return [tag.const];
  }
  return Array.isArray(tag.enum) ? tag.enum : undefined;
};

const untagged = (variant: Json) =>
  JSON.stringify({
    ...variant,
    properties: { ...(variant.properties as Json), _tag: undefined },
  });

/* Tagged variants that differ only in their _tag become one variant with every tag in its enum. */
const mergeTags = (variants: readonly Json[]) => {
  const groups = new Map<string, Json[]>();
  for (const variant of variants) {
    const key =
      tagsOf(variant) === undefined
        ? JSON.stringify(variant)
        : untagged(variant);
    groups.set(key, [...(groups.get(key) ?? []), variant]);
  }
  return [...groups.values()].map(([first, ...rest]) =>
    rest.length === 0 || first === undefined
      ? first
      : {
          ...first,
          properties: {
            ...(first.properties as Json),
            _tag: {
              type: "string",
              enum: [first, ...rest].flatMap(
                (variant) => tagsOf(variant) ?? []
              ),
            },
          },
        }
  );
};

const describes = (description: unknown) =>
  typeof description === "string" && !CONSTRAINT_ONLY.test(description);

const compactNode = (node: Json): Json => {
  if (typeof node.$ref === "string") {
    return {
      $ref: node.$ref,
      ...(describes(node.description) ? { description: node.description } : {}),
    };
  }
  const {
    title: _title,
    additionalProperties,
    required,
    description,
    allOf,
    anyOf,
    pattern,
    minLength: _minLength,
    maxLength: _maxLength,
    ...rest
  } = node;
  const single =
    Array.isArray(allOf) && allOf.length === 1 && isJson(allOf[0])
      ? allOf[0]
      : undefined;
  return {
    ...(single ?? (allOf === undefined ? {} : { allOf })),
    ...rest,
    ...(Array.isArray(anyOf) ? unionOf(anyOf) : {}),
    ...(typeof pattern !== "string" || pattern === TRIMMED
      ? {}
      : { pattern: pattern.replace(ANY_TAIL, "") }),
    ...(additionalProperties === undefined || additionalProperties === false
      ? {}
      : { additionalProperties }),
    ...(Array.isArray(required) && required.length > 0 ? { required } : {}),
    ...(describes(description) ? { description } : {}),
  };
};

/* A one-value enum is a const, and a const needs no type. */
const constNode = (node: Json): Json => {
  if (!(Array.isArray(node.enum) && node.enum.length === 1)) {
    return node;
  }
  const {
    enum: [only],
    type: _type,
    ...rest
  } = node;
  return { const: only, ...rest };
};

export const compact = (value: Json) =>
  transform(value, (node) => constNode(compactNode(node))) as Json;

const referenced = (value: unknown) =>
  new Set(Array.from(JSON.stringify(value).matchAll(REF), ([, name]) => name));

const reachable = (root: Json, defs: Json) => {
  const reached = new Set<string>();
  const pending = [...referenced(root)];
  for (const name of pending) {
    if (!reached.has(name) && defs[name] !== undefined) {
      reached.add(name);
      pending.push(...referenced(defs[name]));
    }
  }
  return Object.fromEntries(
    [...reached].toSorted().map((name) => [name, defs[name]])
  );
};

const inliner = (defs: Json) => {
  const small = new Map(
    Object.entries(defs).filter(
      ([, schema]) =>
        JSON.stringify(schema).length < INLINE_BELOW &&
        referenced(schema).size === 0
    )
  );
  return (node: Json): Json => {
    const name = refName(node);
    const body = name === undefined ? undefined : small.get(name);
    if (!isJson(body)) {
      return node;
    }
    const { $ref: _ref, ...rest } = node;
    return { ...body, ...rest };
  };
};

/* Drops titles, constraint-only descriptions and default keywords, inlines tiny definitions, and keeps only the definitions still referenced. */
export const compactSchema = (root: Json, defs: Json): Json => {
  const compactDefs = compact(defs);
  const inline = inliner(compactDefs);
  const body = transform(compact(root), inline) as Json;
  const $defs = reachable(body, transform(compactDefs, inline) as Json);
  return { ...body, ...(Object.keys($defs).length === 0 ? {} : { $defs }) };
};

const withoutDescription = ({ description: _d, ...rest }: Json) => rest;

const distinct = (schemas: readonly Json[]) => [
  ...new Map(
    schemas.map((schema) => [JSON.stringify(schema), schema])
  ).values(),
];

const primitive = (schema: Json, defs: Json): Json => {
  const name = refName(schema);
  const target = name === undefined ? undefined : defs[name];
  return isJson(target) &&
    typeof target.type === "string" &&
    target.type !== "object"
    ? withoutDescription(target)
    : schema;
};

const looseMerge = (variants: readonly Json[]): Json => {
  const [first] = variants;
  if (
    first === undefined ||
    typeof first.type !== "string" ||
    first.type === "object" ||
    variants.some((variant) => variant.type !== first.type)
  ) {
    return {
      anyOf: distinct(
        variants.flatMap((variant): Json[] =>
          Array.isArray(variant.anyOf)
            ? variant.anyOf.filter(isJson)
            : [variant]
        )
      ),
    };
  }
  const enums = variants.map((variant) => variant.enum);
  return enums.every(Array.isArray)
    ? { type: first.type, enum: [...new Set(enums.flat())] }
    : { type: first.type };
};

/* One property shared by several actions: identical shapes stay as they are, primitives of one type widen to that type, anything else becomes anyOf. */
export const mergeSchemas = (schemas: readonly Json[], defs: Json): Json => {
  const descriptions = new Set(
    schemas.flatMap(({ description }) =>
      typeof description === "string" ? [description] : []
    )
  );
  const [description] = descriptions.size === 1 ? descriptions : [];
  const shapes = distinct(schemas.map(withoutDescription));
  const resolved =
    shapes.length === 1
      ? shapes
      : distinct(shapes.map((shape) => primitive(shape, defs)));
  return {
    ...(resolved.length === 1 ? resolved[0] : looseMerge(resolved)),
    ...(description === undefined ? {} : { description }),
  };
};

const objectsOf = (node: Json, defs: Json): readonly Json[] => {
  const name = refName(node);
  const target = name === undefined ? node : defs[name];
  if (!isJson(target)) {
    return [];
  }
  return Array.isArray(target.anyOf)
    ? target.anyOf.filter(isJson).flatMap((each) => objectsOf(each, defs))
    : [target];
};

/* The properties an input accepts and those every shape requires, reading through a root $ref and unions. */
export const fieldsOf = (schema: Json) => {
  const defs = isJson(schema.$defs) ? schema.$defs : {};
  const shapes = objectsOf(schema, defs);
  const properties = Object.assign(
    {},
    ...shapes.map((shape) => (isJson(shape.properties) ? shape.properties : {}))
  ) as Json;
  const required = Object.keys(properties).filter((field) =>
    shapes.every(
      (shape) => Array.isArray(shape.required) && shape.required.includes(field)
    )
  );
  return { properties, required };
};
