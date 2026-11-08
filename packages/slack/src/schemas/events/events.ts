import { Schema } from "effect";

const SlackAuthorization = Schema.Struct({
  team_id: Schema.optional(Schema.NullOr(Schema.String)),
  user_id: Schema.String,
  is_bot: Schema.optional(Schema.Boolean),
});

export const EventCallback = Schema.Struct({
  type: Schema.Literal("event_callback"),
  team_id: Schema.String,
  api_app_id: Schema.optional(Schema.String),
  event_id: Schema.String,
  event_time: Schema.optional(Schema.Number),
  authorizations: Schema.optionalWith(Schema.Array(SlackAuthorization), {
    default: () => [],
  }),
  event: Schema.Struct(
    { type: Schema.String },
    Schema.Record({ key: Schema.String, value: Schema.Unknown })
  ),
});
export type EventCallback = typeof EventCallback.Type;

const UrlVerification = Schema.Struct({
  type: Schema.Literal("url_verification"),
  challenge: Schema.String,
});

const AppRateLimited = Schema.Struct({
  type: Schema.Literal("app_rate_limited"),
  team_id: Schema.String,
  minute_rate_limited: Schema.Number,
});

export const SlackDelivery = Schema.Union(
  EventCallback,
  UrlVerification,
  AppRateLimited
);
export type SlackDelivery = typeof SlackDelivery.Type;

export const SocketEnvelope = Schema.Struct({
  type: Schema.String,
  envelope_id: Schema.optional(Schema.String),
  payload: Schema.optional(Schema.Unknown),
  reason: Schema.optional(Schema.String),
  retry_attempt: Schema.optional(Schema.Number),
});
export type SocketEnvelope = typeof SocketEnvelope.Type;
