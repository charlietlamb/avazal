import { Schema } from "effect";

const CONTROL = /\p{Cc}/u;

export const withoutControl = <A extends string, I, R>(
  self: Schema.Schema<A, I, R>
) =>
  self.pipe(
    Schema.filter((text) => !CONTROL.test(text), {
      message: () => "an id never holds a control character",
    })
  );

export const IdText = Schema.String.pipe(withoutControl);

export const PrefixedText = <const Prefix extends string>(prefix: Prefix) =>
  Schema.TemplateLiteral(prefix, Schema.String).pipe(withoutControl);

export const PrefixedId = <
  const Prefix extends string,
  const Brand extends string,
>(
  prefix: Prefix,
  brand: Brand
) =>
  PrefixedText(prefix)
    .pipe(Schema.brand(brand))
    .annotations({ identifier: brand });
