import { readFileSync } from "node:fs";
import { Schema } from "effect";

export const ReviewComment = Schema.Struct({
  id: Schema.Number,
  pr: Schema.Number,
  created_at: Schema.String,
  author: Schema.String,
  path: Schema.NullOr(Schema.String),
  in_reply_to_id: Schema.NullOr(Schema.Number),
  body: Schema.String,
});
export type ReviewComment = typeof ReviewComment.Type;

const decode = Schema.decodeUnknownSync(Schema.parseJson(ReviewComment));

export const loadReviews = (): readonly ReviewComment[] =>
  readFileSync(new URL("raw/review-comments.jsonl", import.meta.url), "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => decode(line));
