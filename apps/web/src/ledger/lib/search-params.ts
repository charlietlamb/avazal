import { Option, Schema } from "effect";

type Fields = Readonly<Record<string, Schema.Schema.AnyNoContext>>;

export type SearchOf<F extends Fields> = {
  readonly [K in keyof F]?: Schema.Schema.Type<F[K]>;
};

export const searchParams =
  <F extends Fields>(fields: F) =>
  (search: Record<string, unknown>): SearchOf<F> =>
    Object.fromEntries(
      Object.entries(fields).flatMap(([key, schema]) =>
        Option.match(Schema.decodeUnknownOption(schema)(search[key]), {
          onNone: () => [],
          onSome: (value) => [[key, value]],
        })
      )
    ) as SearchOf<F>;
