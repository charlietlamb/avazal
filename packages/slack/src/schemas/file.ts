import { Schema } from "effect";

export const SlackFile = Schema.Struct({
  id: Schema.String,
  name: Schema.optional(Schema.String),
  title: Schema.optional(Schema.String),
  mimetype: Schema.optional(Schema.String),
  filetype: Schema.optional(Schema.String),
  mode: Schema.optional(Schema.String),
  file_access: Schema.optional(Schema.String),
  size: Schema.optional(Schema.Number),
  url_private: Schema.optional(Schema.String),
  url_private_download: Schema.optional(Schema.String),
  thumb_360: Schema.optional(Schema.String),
  thumb_480: Schema.optional(Schema.String),
  original_w: Schema.optional(Schema.Number),
  original_h: Schema.optional(Schema.Number),
  is_external: Schema.optional(Schema.Boolean),
  external_type: Schema.optional(Schema.String),
  permalink: Schema.optional(Schema.String),
  created: Schema.optional(Schema.Number),
  user: Schema.optional(Schema.String),
});
export type SlackFile = typeof SlackFile.Type;
