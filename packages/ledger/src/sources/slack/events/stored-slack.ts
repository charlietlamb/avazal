import { Schema } from "effect";

export const ChannelRecord = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  topic: Schema.String,
  teamId: Schema.String,
});
export type ChannelRecord = typeof ChannelRecord.Type;

const StoredEvent = Schema.Struct({
  kind: Schema.Literal("event"),
  channel: ChannelRecord,
  eventId: Schema.String,
  eventTime: Schema.Number,
  event: Schema.Unknown,
});

const StoredPage = Schema.Struct({
  kind: Schema.Literal("page"),
  channel: ChannelRecord,
  messages: Schema.Array(Schema.Unknown),
});

export const StoredSlack = Schema.Union(StoredEvent, StoredPage);
export type StoredSlack = typeof StoredSlack.Type;

export const StoredSlackJson = Schema.parseJson(StoredSlack);
