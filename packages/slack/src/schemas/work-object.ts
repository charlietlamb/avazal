import { Schema } from "effect";

const SlackWorkObjectText = Schema.Struct({ text: Schema.String });

export const SlackWorkObjectField = Schema.Struct({
  label: Schema.String,
  field_name: Schema.optional(Schema.String),
  field_type: Schema.optional(Schema.String),
  text: Schema.optional(Schema.Union(Schema.String, Schema.Number)),
  tag: Schema.optional(
    Schema.Array(
      Schema.Struct({
        text: Schema.String,
        color: Schema.optional(Schema.String),
      })
    )
  ),
  rich_text: Schema.optional(Schema.Unknown),
  user: Schema.optional(
    Schema.Array(Schema.Struct({ user_id: Schema.optional(Schema.String) }))
  ),
  timestamp: Schema.optional(Schema.Array(Schema.Number)),
});
export type SlackWorkObjectField = typeof SlackWorkObjectField.Type;

export const SlackWorkObjectButton = Schema.Struct({
  type: Schema.Literal("button"),
  text: SlackWorkObjectText,
  url: Schema.optional(Schema.String),
  style: Schema.optional(Schema.String),
});

const SlackWorkObjectLayout = Schema.Struct({
  title: Schema.optional(SlackWorkObjectText),
  subtitle: Schema.optional(SlackWorkObjectText),
  header_title: Schema.optional(SlackWorkObjectText),
  fields: Schema.optional(
    Schema.Struct({ elements: Schema.Array(Schema.Unknown) })
  ),
  actions: Schema.optional(
    Schema.Struct({
      primary_actions: Schema.optional(Schema.Array(Schema.Unknown)),
    })
  ),
});
export type SlackWorkObjectLayout = typeof SlackWorkObjectLayout.Type;

export const SlackWorkObject = Schema.Struct({
  app_id: Schema.optional(Schema.String),
  external_url: Schema.optional(Schema.String),
  product_name: Schema.optional(Schema.String),
  app_name: Schema.optional(Schema.String),
  display_type: Schema.optional(Schema.String),
  layouts: Schema.Record({ key: Schema.String, value: SlackWorkObjectLayout }),
});
export type SlackWorkObject = typeof SlackWorkObject.Type;
