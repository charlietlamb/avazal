import { Schema, SchemaAST } from "effect";

const CONTROL = /\p{Cc}/u;

export const withoutControl = <A extends string, I, R>(
  self: Schema.Schema<A, I, R>
) =>
  self.pipe(
    Schema.filter((text) => !CONTROL.test(text), {
      message: () => "an id never holds a control character",
    })
  );

/* Effect drops a refinement's description from JSON Schema unless it also carries a jsonSchema annotation. */
export const describedId = <S extends Schema.Annotable.All>(
  self: S,
  description: string
): Schema.Annotable.Self<S> =>
  self.annotations(
    SchemaAST.isRefinement(self.ast)
      ? { description, jsonSchema: { description } }
      : { description }
  );

export const IdText = Schema.String.pipe(withoutControl);

const PrefixedText = <const Prefix extends string>(prefix: Prefix) =>
  Schema.TemplateLiteral(prefix, Schema.String).pipe(withoutControl);

const idAnnotations = (identifier: string, description: string) => ({
  identifier,
  description,
  jsonSchema: { description },
});

export const identifiedId = <S extends Schema.Annotable.All>(
  self: S,
  identifier: string,
  description: string
): Schema.Annotable.Self<S> =>
  self.annotations(idAnnotations(identifier, description));

export const NamedId = <const Prefix extends string>(
  prefix: Prefix,
  identifier: string,
  description: string
) => PrefixedText(prefix).annotations(idAnnotations(identifier, description));

export const PrefixedId = <
  const Prefix extends string,
  const Brand extends string,
>(
  prefix: Prefix,
  brand: Brand,
  description: string
) =>
  PrefixedText(prefix)
    .pipe(Schema.brand(brand))
    .annotations(idAnnotations(brand, description));
