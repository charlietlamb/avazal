import { Schema } from "effect";

const SlackRef = Schema.Struct({ id: Schema.String });

const FieldValue = Schema.Struct({
  type: Schema.String,
  value: Schema.optional(Schema.NullOr(Schema.String)),
  selected_option: Schema.optional(
    Schema.NullOr(Schema.Struct({ value: Schema.String }))
  ),
});

const ViewState = Schema.Struct({
  values: Schema.Record({
    key: Schema.String,
    value: Schema.Record({ key: Schema.String, value: FieldValue }),
  }),
});

export const InteractionView = Schema.Struct({
  id: Schema.String,
  callback_id: Schema.String,
  private_metadata: Schema.String,
  state: Schema.optional(ViewState),
});
export type InteractionView = typeof InteractionView.Type;

const SelectedOption = Schema.Struct({ value: Schema.String });

export const InteractionAction = Schema.Struct({
  type: Schema.String,
  action_id: Schema.String,
  block_id: Schema.String,
  value: Schema.optional(Schema.String),
  selected_option: Schema.optional(SelectedOption),
  selected_options: Schema.optional(Schema.Array(SelectedOption)),
});
export type InteractionAction = typeof InteractionAction.Type;

const common = { user: SlackRef, team: SlackRef };

export const BlockActions = Schema.Struct({
  type: Schema.Literal("block_actions"),
  ...common,
  trigger_id: Schema.String,
  actions: Schema.Array(InteractionAction),
  view: Schema.optional(InteractionView),
  channel: Schema.optional(SlackRef),
  message: Schema.optional(Schema.Struct({ ts: Schema.String })),
});
export type BlockActions = typeof BlockActions.Type;

export const ViewSubmission = Schema.Struct({
  type: Schema.Literal("view_submission"),
  ...common,
  trigger_id: Schema.optional(Schema.String),
  view: InteractionView,
});
export type ViewSubmission = typeof ViewSubmission.Type;

export const ViewClosed = Schema.Struct({
  type: Schema.Literal("view_closed"),
  ...common,
  view: InteractionView,
});
export type ViewClosed = typeof ViewClosed.Type;

export const MessageAction = Schema.Struct({
  type: Schema.Literal("message_action"),
  ...common,
  trigger_id: Schema.String,
  callback_id: Schema.String,
  channel: SlackRef,
  message: Schema.Struct({
    ts: Schema.String,
    thread_ts: Schema.optional(Schema.String),
    text: Schema.optional(Schema.String),
    user: Schema.optional(Schema.String),
  }),
});
export type MessageAction = typeof MessageAction.Type;

export const Interaction = Schema.Union(
  BlockActions,
  ViewSubmission,
  ViewClosed,
  MessageAction
);
export type Interaction = typeof Interaction.Type;
