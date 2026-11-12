import { HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";

export const PAGE_LIMIT_DEFAULT = 50;
export const PAGE_LIMIT_MAX = 100;

export const PageRequest = Schema.Struct({
  cursor: Schema.optional(
    Schema.String.pipe(Schema.minLength(1), Schema.maxLength(2048))
  ).annotations({
    description:
      "The nextCursor from the previous page. Omit it for the first page.",
  }),
  limit: Schema.optional(
    Schema.Int.pipe(Schema.between(1, PAGE_LIMIT_MAX))
  ).annotations({
    description: `Items per page, ${PAGE_LIMIT_DEFAULT} by default.`,
  }),
});
export type PageRequest = typeof PageRequest.Type;

export const pageFields = <A, I, R>(item: Schema.Schema<A, I, R>) => ({
  items: Schema.Array(item),
  nextCursor: Schema.NullOr(Schema.String).annotations({
    description:
      "Pass this as cursor to get the next page. null on the last page.",
  }),
});

export const Page = <A, I, R>(item: Schema.Schema<A, I, R>) =>
  Schema.Struct(pageFields(item));

export interface Page<A> {
  readonly items: readonly A[];
  readonly nextCursor: string | null;
}

export class InvalidCursor extends Schema.TaggedError<InvalidCursor>()(
  "InvalidCursor",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 400 })
) {}
