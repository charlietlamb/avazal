import { Schema } from "effect";
import { SlackFile } from "./file";

const NumberOrString = Schema.Union(Schema.Number, Schema.String);

const SlackMessageBlock = Schema.Struct({
  message: Schema.optional(
    Schema.Struct({ blocks: Schema.optional(Schema.Array(Schema.Unknown)) })
  ),
});

const SlackAttachmentField = Schema.Struct({
  title: Schema.optional(Schema.String),
  value: Schema.optional(Schema.String),
  short: Schema.optional(Schema.Boolean),
});

export const SlackAttachment = Schema.Struct({
  id: Schema.optional(Schema.Number),
  blocks: Schema.optional(Schema.Array(Schema.Unknown)),
  color: Schema.optional(Schema.String),
  fallback: Schema.optional(Schema.String),
  pretext: Schema.optional(Schema.String),
  author_name: Schema.optional(Schema.String),
  author_link: Schema.optional(Schema.String),
  author_icon: Schema.optional(Schema.String),
  author_id: Schema.optional(Schema.String),
  title: Schema.optional(Schema.String),
  title_link: Schema.optional(Schema.String),
  text: Schema.optional(Schema.String),
  fields: Schema.optional(Schema.Array(SlackAttachmentField)),
  image_url: Schema.optional(Schema.String),
  image_width: Schema.optional(Schema.Number),
  image_height: Schema.optional(Schema.Number),
  thumb_url: Schema.optional(Schema.String),
  video_html: Schema.optional(Schema.String),
  video_url: Schema.optional(Schema.String),
  footer: Schema.optional(Schema.String),
  footer_icon: Schema.optional(Schema.String),
  ts: Schema.optional(NumberOrString),
  mrkdwn_in: Schema.optional(Schema.Array(Schema.String)),
  from_url: Schema.optional(Schema.String),
  original_url: Schema.optional(Schema.String),
  service_name: Schema.optional(Schema.String),
  service_icon: Schema.optional(Schema.String),
  is_msg_unfurl: Schema.optional(Schema.Boolean),
  is_share: Schema.optional(Schema.Boolean),
  is_reply_unfurl: Schema.optional(Schema.Boolean),
  channel_id: Schema.optional(Schema.String),
  message_blocks: Schema.optional(Schema.Array(SlackMessageBlock)),
  file_id: Schema.optional(Schema.String),
  files: Schema.optional(Schema.Array(SlackFile)),
  list_record: Schema.optional(Schema.Unknown),
  work_object_entity: Schema.optional(Schema.Unknown),
  actions: Schema.optional(Schema.Array(Schema.Unknown)),
});
export type SlackAttachment = typeof SlackAttachment.Type;
