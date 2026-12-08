import { Schema } from "effect";
import { Text } from "./text";

export const Cursor = Text(2048);

export const MAX_PAGE = 100;

export const Limit = Schema.Int.pipe(Schema.between(1, MAX_PAGE));

export const pageLimit = (max: number) =>
  Schema.optionalWith(Schema.Int.pipe(Schema.between(1, max)), {
    default: () => 25,
  });

export const PageLimit = pageLimit(MAX_PAGE);

export const Page = <A, I, R>(item: Schema.Schema<A, I, R>, max = MAX_PAGE) =>
  Schema.Struct({
    items: Schema.Array(item).pipe(Schema.maxItems(max)),
    nextCursor: Schema.NullOr(Cursor),
  });
