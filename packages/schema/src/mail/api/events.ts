import { Schema } from "effect";

export const MailHint = Schema.Struct({
  accountId: Schema.String,
  seq: Schema.Number,
});
export type MailHint = typeof MailHint.Type;

const StoredMailEvent = Schema.Struct({
  seq: Schema.Number,
  type: Schema.String,
  payload: Schema.Unknown,
  createdAt: Schema.Date,
});
export type StoredMailEvent = typeof StoredMailEvent.Type;

export const MailEventPage = Schema.Struct({
  events: Schema.Array(StoredMailEvent),
});

export const MailEventHeads = Schema.Record({
  key: Schema.String,
  value: Schema.Number,
});
