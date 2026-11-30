import { HttpServerResponse } from "@effect/platform";
import {
  SchemaAST as AST,
  Option,
  ParseResult,
  Predicate,
  Schema,
} from "effect";

type Encode = (value: unknown) => unknown;
type Accept = (value: unknown) => boolean;

const viaEffect = (ast: AST.AST): Encode =>
  ParseResult.encodeUnknownSync(Schema.make(ast));

const typeLiteralOf = (ast: AST.AST): AST.TypeLiteral | undefined => {
  const type = AST.typeAST(ast);
  if (AST.isRefinement(type)) {
    return typeLiteralOf(type.from);
  }
  return AST.isTypeLiteral(type) ? type : undefined;
};

const tagsOf = (ast: AST.AST) =>
  (typeLiteralOf(ast)?.propertySignatures ?? []).flatMap((signature) => {
    const type = AST.typeAST(signature.type);
    return !signature.isOptional && AST.isLiteral(type)
      ? [[signature.name, type.literal] as const]
      : [];
  });

const cheapAcceptor = (
  ast: AST.AST,
  uniqueTags: boolean
): Accept | undefined => {
  if (AST.isLiteral(ast)) {
    return (value) => value === ast.literal;
  }
  if (AST.isStringKeyword(ast)) {
    return Predicate.isString;
  }
  if (AST.isNumberKeyword(ast)) {
    return Predicate.isNumber;
  }
  if (AST.isBooleanKeyword(ast)) {
    return Predicate.isBoolean;
  }
  if (AST.isUndefinedKeyword(ast)) {
    return Predicate.isUndefined;
  }
  const tags = tagsOf(ast);
  return uniqueTags && tags.length > 0
    ? (value) =>
        Predicate.isRecord(value) &&
        tags.every(([key, literal]) => value[key] === literal)
    : undefined;
};

const union = (ast: AST.Union, go: (ast: AST.AST) => Encode): Encode => {
  const keys = ast.types.map((member) => JSON.stringify(tagsOf(member)));
  const members = ast.types.map((member, index) => ({
    member,
    accept: cheapAcceptor(
      member,
      keys.filter((key) => key === keys[index]).length === 1
    ),
  }));
  const choices = [
    ...members.filter(({ accept }) => accept !== undefined),
    ...members.filter(({ accept }) => accept === undefined),
  ].map(({ member, accept }, index, ordered) => ({
    accept:
      index === ordered.length - 1
        ? Predicate.isUnknown
        : (accept ?? ParseResult.is(Schema.make(AST.typeAST(member)))),
    encode: go(member),
  }));
  return (value) =>
    choices.find((choice) => choice.accept(value))?.encode(value);
};

const typeLiteral = (
  ast: AST.TypeLiteral,
  go: (ast: AST.AST) => Encode
): Encode => {
  const properties = ast.propertySignatures.map((signature) => ({
    name: signature.name,
    optional: signature.isOptional,
    encode: go(signature.type),
  }));
  return (value) => {
    const record = value as Record<PropertyKey, unknown>;
    const out: Record<PropertyKey, unknown> = {};
    for (const { name, optional, encode } of properties) {
      if (!optional || Object.hasOwn(record, name)) {
        out[name] = encode(record[name]);
      }
    }
    return out;
  };
};

const renamed = (
  transformation: AST.TypeLiteralTransformation,
  from: Encode
): Encode => {
  const steps = transformation.propertySignatureTransformations;
  return (value) => {
    const record: Record<PropertyKey, unknown> = {
      ...(value as Record<PropertyKey, unknown>),
    };
    for (const step of steps) {
      const encoded = step.encode(
        Object.hasOwn(record, step.to)
          ? Option.some(record[step.to])
          : Option.none()
      );
      delete record[step.to];
      if (Option.isSome(encoded)) {
        record[step.from] = encoded.value;
      }
    }
    return from(record);
  };
};

const array = (ast: AST.TupleType, go: (ast: AST.AST) => Encode) => {
  const [rest, ...after] = ast.rest;
  if (
    rest === undefined ||
    after.length > 0 ||
    ast.elements.some((element) => element.isOptional)
  ) {
    return viaEffect(ast);
  }
  const elements = ast.elements.map((element) => go(element.type));
  const item = go(rest.type);
  return (value: unknown) =>
    (value as readonly unknown[]).map((entry, index) =>
      (elements[index] ?? item)(entry)
    );
};

const compile = (root: AST.AST): Encode => {
  const memo = new Map<AST.AST, Encode>();
  const go = (ast: AST.AST): Encode => {
    const known = memo.get(ast);
    if (known !== undefined) {
      return known;
    }
    let compiled: Encode | undefined;
    const encode: Encode = (value) => {
      compiled ??= toEncoder(ast);
      return compiled(value);
    };
    memo.set(ast, encode);
    return encode;
  };
  const toEncoder = (ast: AST.AST): Encode => {
    switch (ast._tag) {
      case "Refinement":
        return go(ast.from);
      case "Suspend":
        return go(ast.f());
      case "Union":
        return union(ast, go);
      case "TypeLiteral":
        return ast.indexSignatures.length === 0
          ? typeLiteral(ast, go)
          : viaEffect(ast);
      case "TupleType":
        return array(ast, go);
      case "Transformation":
        return AST.isTypeLiteralTransformation(ast.transformation)
          ? renamed(ast.transformation, go(ast.from))
          : viaEffect(ast);
      case "Declaration":
        return viaEffect(ast);
      default:
        return (value) => value;
    }
  };
  return go(root);
};

export const trustedEncoder = <A, I>(schema: Schema.Schema<A, I>) =>
  compile(schema.ast) as (value: A) => I;

export const trustedJson = <A, I>(schema: Schema.Schema<A, I>) => {
  const encode = trustedEncoder(schema);
  return (value: A) => HttpServerResponse.unsafeJson(encode(value));
};
