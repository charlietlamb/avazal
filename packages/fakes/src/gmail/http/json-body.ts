import { Schema } from "effect";

export const decodeJson = <A, I>(schema: Schema.Schema<A, I>, text: string) =>
  Schema.decodeUnknownOption(Schema.parseJson(schema), {
    onExcessProperty: "preserve",
  })(text);

export const readBody = async <A, I>(
  schema: Schema.Schema<A, I>,
  request: Request
) => decodeJson(schema, await request.text());

export const optional = <S extends Schema.Schema.Any>(schema: S) =>
  Schema.optionalWith(schema, { exact: true });
