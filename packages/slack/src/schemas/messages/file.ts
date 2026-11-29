import { Schema } from "effect";

const FileShare = Schema.Struct({
  ts: Schema.String,
  thread_ts: Schema.optional(Schema.String),
});

const SharesByChannel = Schema.Record({
  key: Schema.String,
  value: Schema.Array(FileShare),
});

export const SlackFile = Schema.Struct({
  id: Schema.String,
  name: Schema.optional(Schema.String),
  title: Schema.optional(Schema.String),
  mimetype: Schema.optional(Schema.String),
  filetype: Schema.optional(Schema.String),
  updated: Schema.optional(Schema.Number),
  mode: Schema.optional(Schema.String),
  file_access: Schema.optional(Schema.String),
  size: Schema.optional(Schema.Number),
  url_private: Schema.optional(Schema.String),
  url_private_download: Schema.optional(Schema.String),
  thumb_tiny: Schema.optional(Schema.String),
  thumb_360: Schema.optional(Schema.String),
  thumb_480: Schema.optional(Schema.String),
  thumb_720: Schema.optional(Schema.String),
  thumb_video: Schema.optional(Schema.String),
  thumb_video_w: Schema.optional(Schema.Number),
  thumb_video_h: Schema.optional(Schema.Number),
  original_w: Schema.optional(Schema.Number),
  original_h: Schema.optional(Schema.Number),
  duration_ms: Schema.optional(Schema.Number),
  is_external: Schema.optional(Schema.Boolean),
  external_type: Schema.optional(Schema.String),
  permalink: Schema.optional(Schema.String),
  created: Schema.optional(Schema.Number),
  user: Schema.optional(Schema.String),
  shares: Schema.optional(
    Schema.Struct({
      public: Schema.optional(SharesByChannel),
      private: Schema.optional(SharesByChannel),
    })
  ),
});
export type SlackFile = typeof SlackFile.Type;
