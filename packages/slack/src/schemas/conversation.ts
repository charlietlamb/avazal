import { Schema } from "effect";

const Text = Schema.Struct({ value: Schema.optional(Schema.String) });

export const SlackConversation = Schema.Struct({
  id: Schema.String,
  name: Schema.optional(Schema.String),
  is_channel: Schema.optional(Schema.Boolean),
  is_group: Schema.optional(Schema.Boolean),
  is_im: Schema.optional(Schema.Boolean),
  is_mpim: Schema.optional(Schema.Boolean),
  is_private: Schema.optional(Schema.Boolean),
  is_archived: Schema.optional(Schema.Boolean),
  is_general: Schema.optional(Schema.Boolean),
  is_shared: Schema.optional(Schema.Boolean),
  is_ext_shared: Schema.optional(Schema.Boolean),
  is_org_shared: Schema.optional(Schema.Boolean),
  is_pending_ext_shared: Schema.optional(Schema.Boolean),
  is_read_only: Schema.optional(Schema.Boolean),
  is_member: Schema.optional(Schema.Boolean),
  is_open: Schema.optional(Schema.Boolean),
  user: Schema.optional(Schema.String),
  topic: Schema.optional(Text),
  purpose: Schema.optional(Text),
  created: Schema.optional(Schema.Number),
  creator: Schema.optional(Schema.String),
  last_read: Schema.optional(Schema.String),
  num_members: Schema.optional(Schema.Number),
  properties: Schema.optional(Schema.Unknown),
});
export type SlackConversation = typeof SlackConversation.Type;
