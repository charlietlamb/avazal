import { Schema } from "effect";

export const BUDGET_HEADER = "x-avazal-budget";
export const BUDGET_TOKENS = "tokens";
export const TOKEN_BUDGET = 8000;
export const ITEM_BUDGET = TOKEN_BUDGET / 2;
const BYTES_PER_TOKEN = 4;
export const TRIMMED_TEXT = 2000;

const utf8 = new TextEncoder();

export const tokensOf = (value: unknown) =>
  Math.ceil(
    utf8.encode(JSON.stringify(value) ?? "").byteLength / BYTES_PER_TOKEN
  );

export const clipText = (text: string, length: number) => {
  const clipped = text.slice(0, length);
  return clipped.isWellFormed() ? clipped : clipped.slice(0, -1);
};

export const fits = (value: unknown) => tokensOf(value) <= TOKEN_BUDGET;

export const Hinted = <F extends Schema.Struct.Fields>(
  schema: Schema.Struct<F>
) => Schema.Struct({ ...schema.fields, hint: Schema.optional(Schema.String) });
