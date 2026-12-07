import { Schema } from "effect";

export const BUDGET_HEADER = "x-avazal-budget";
export const BUDGET_TOKENS = "tokens";
export const TOKEN_BUDGET = 8000;
export const ITEM_BUDGET = TOKEN_BUDGET / 2;
const CHARS_PER_TOKEN = 4;
export const TRIMMED_TEXT = 2000;

export const tokensOf = (value: unknown) =>
  Math.ceil(JSON.stringify(value).length / CHARS_PER_TOKEN);

export const fits = (value: unknown) => tokensOf(value) <= TOKEN_BUDGET;

export const Hinted = <F extends Schema.Struct.Fields>(
  schema: Schema.Struct<F>
) => Schema.Struct({ ...schema.fields, hint: Schema.optional(Schema.String) });
