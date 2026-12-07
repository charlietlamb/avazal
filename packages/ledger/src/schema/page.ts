import { Schema } from "effect";
import { Text } from "./text";

export const Cursor = Text(2048);

export const MAX_PAGE = 100;

export const Limit = Schema.Int.pipe(Schema.between(1, MAX_PAGE));

export const PageLimit = Schema.optionalWith(Limit, { default: () => 25 });

export const Page = <A, I, R>(item: Schema.Schema<A, I, R>) =>
  Schema.Struct({
    items: Schema.Array(item).pipe(Schema.maxItems(MAX_PAGE)),
    nextCursor: Schema.NullOr(Cursor),
  });
