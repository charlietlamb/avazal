import { Schema } from "effect";
import { SlackPlan, SlackTaskCard } from "@/chat/app-content/slack/slack-plan";
import { TableBlock } from "@/chat/app-content/slack/slack-table";
import { TextObject } from "@/chat/app-content/slack/slack-text";

const Elements = Schema.Array(Schema.Unknown);
const blockId = Schema.optional(Schema.String);

export const SlackFileRef = Schema.Struct({
  url: Schema.optional(Schema.String),
  id: Schema.optional(Schema.String),
});

const CallParticipant = Schema.Struct({
  slack_id: Schema.optional(Schema.String),
  external_id: Schema.optional(Schema.String),
});

const RemoteFile = Schema.Struct({
  id: Schema.optional(Schema.String),
  name: Schema.optional(Schema.String),
  title: Schema.optional(Schema.String),
  filetype: Schema.optional(Schema.String),
  pretty_type: Schema.optional(Schema.String),
  external_url: Schema.optional(Schema.String),
  permalink: Schema.optional(Schema.String),
});

export const Block = Schema.Union(
  SlackPlan,
  SlackTaskCard,
  Schema.Struct({ type: Schema.Literal("header"), text: TextObject }),
  Schema.Struct({ type: Schema.Literal("divider") }),
  Schema.Struct({
    type: Schema.Literal("section"),
    block_id: blockId,
    text: Schema.optional(TextObject),
    fields: Schema.optional(Schema.Array(TextObject)),
    accessory: Schema.optional(Schema.Unknown),
  }),
  Schema.Struct({ type: Schema.Literal("context"), elements: Elements }),
  Schema.Struct({
    type: Schema.Literal("actions"),
    block_id: blockId,
    elements: Elements,
  }),
  Schema.Struct({ type: Schema.Literal("rich_text"), elements: Elements }),
  Schema.Struct({ type: Schema.Literal("markdown"), text: Schema.String }),
  Schema.Struct({
    type: Schema.Literal("image"),
    image_url: Schema.optional(Schema.String),
    slack_file: Schema.optional(SlackFileRef),
    alt_text: Schema.optional(Schema.String),
    title: Schema.optional(TextObject),
    image_width: Schema.optional(Schema.Number),
    image_height: Schema.optional(Schema.Number),
  }),
  TableBlock,
  Schema.Struct({
    type: Schema.Literal("video"),
    title: TextObject,
    title_url: Schema.optional(Schema.String),
    video_url: Schema.String,
    thumbnail_url: Schema.String,
    alt_text: Schema.optional(Schema.String),
    description: Schema.optional(TextObject),
    author_name: Schema.optional(Schema.String),
    provider_name: Schema.optional(Schema.String),
    provider_icon_url: Schema.optional(Schema.String),
  }),
  Schema.Struct({
    type: Schema.Literal("file"),
    external_id: Schema.String,
    source: Schema.optional(Schema.String),
    file: Schema.optional(RemoteFile),
  }),
  Schema.Struct({
    type: Schema.Literal("call"),
    call: Schema.Struct({
      v1: Schema.Struct({
        name: Schema.optional(Schema.String),
        join_url: Schema.optional(Schema.String),
        date_start: Schema.optional(Schema.Number),
        date_end: Schema.optional(Schema.Number),
        active_participants: Schema.optional(Schema.Array(CallParticipant)),
        all_participants: Schema.optional(Schema.Array(CallParticipant)),
      }),
    }),
  }),
  Schema.Struct({
    type: Schema.Literal("input"),
    block_id: blockId,
    label: TextObject,
    element: Schema.Unknown,
    hint: Schema.optional(TextObject),
    optional: Schema.optional(Schema.Boolean),
  })
);
export type Block = typeof Block.Type;
