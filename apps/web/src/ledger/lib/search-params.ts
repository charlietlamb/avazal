import { Option, Schema } from "effect";

type Fields = Readonly<Record<string, Schema.Schema.AnyNoContext>>;

export type SearchOf<F extends Fields> = {
  readonly [K in keyof F]?: Schema.Schema.Type<F[K]>;
};

const asText = (value: unknown): unknown => {
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return Array.isArray(value) ? value.map(asText) : value;
};

export const searchParams =
  <F extends Fields>(fields: F) =>
  (search: Record<string, unknown>): SearchOf<F> =>
    Object.fromEntries(
      Object.entries(fields).map(([key, schema]) => [
        key,
        Option.getOrUndefined(
          Schema.decodeUnknownOption(schema)(asText(search[key]))
        ),
      ])
    ) as SearchOf<F>;
