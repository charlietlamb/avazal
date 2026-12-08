import { Schema } from "effect";

export const ChannelRecord = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  topic: Schema.String,
  teamId: Schema.String,
  restricted: Schema.optional(Schema.Boolean),
});
export type ChannelRecord = typeof ChannelRecord.Type;

export const SlackPerson = Schema.Struct({
  name: Schema.String,
  image: Schema.optional(Schema.String),
  bot: Schema.optional(Schema.Boolean),
});
export type SlackPerson = typeof SlackPerson.Type;

const People = Schema.optional(
  Schema.Record({ key: Schema.String, value: SlackPerson })
);

const StoredEvent = Schema.Struct({
  kind: Schema.Literal("event"),
  channel: ChannelRecord,
  people: People,
  eventId: Schema.String,
  eventTime: Schema.Number,
  appId: Schema.optional(Schema.String),
  appBotUsers: Schema.optional(Schema.Array(Schema.String)),
  event: Schema.Unknown,
});

const StoredPage = Schema.Struct({
  kind: Schema.Literal("page"),
  channel: ChannelRecord,
  people: People,
  messages: Schema.Array(Schema.Unknown),
});

export const StoredSlack = Schema.Union(StoredEvent, StoredPage);
export type StoredSlack = typeof StoredSlack.Type;

export const StoredSlackJson = Schema.parseJson(StoredSlack);
