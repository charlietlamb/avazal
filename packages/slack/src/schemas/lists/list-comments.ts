import { Schema } from "effect";
import { lenient } from "../lenient";

const CommentRoot = Schema.Struct({
  subtype: Schema.Literal("list_record_comment"),
  ts: Schema.optional(Schema.String),
  reply_count: Schema.optional(Schema.NonNegativeInt),
  slack_list: Schema.Struct({ list_record_id: Schema.String }),
});
export type CommentRoot = typeof CommentRoot.Type;

export const CommentRoots = Schema.Struct({
  messages: Schema.Array(lenient(CommentRoot)),
  has_more: Schema.optional(Schema.Boolean),
});
