import { Effect, Encoding, Option, Schema } from "effect";
import { PageCursor } from "../read";
import { InvalidQuery } from "../store";

const CursorJson = Schema.parseJson(PageCursor);

export const readCursor = (input?: string) => {
  if (!input) {
    return Effect.succeed(undefined);
  }
  const cursor = Encoding.decodeBase64UrlString(input).pipe(
    Option.getRight,
    Option.flatMap(Schema.decodeUnknownOption(CursorJson))
  );
  return Option.match(cursor, {
    onNone: () =>
      Effect.fail(
        new InvalidQuery({ hint: "Start again without the invalid cursor" })
      ),
    onSome: Effect.succeed,
  });
};

export interface PageRow<A> {
  readonly cursor: PageCursor | null;
  readonly item: A | null;
}

export const makePage = <A>(rows: readonly PageRow<A>[], limit: number) => {
  const last = rows[limit - 1]?.cursor;
  return {
    items: rows
      .slice(0, limit)
      .flatMap(({ item }) => (item === null ? [] : [item])),
    nextCursor:
      rows.length > limit && last
        ? Encoding.encodeBase64Url(Schema.encodeSync(CursorJson)(last))
        : null,
  };
};
