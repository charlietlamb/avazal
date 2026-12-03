import { Option, Schema } from "effect";

export const NoticeCursor = Schema.Struct({
  feedId: Schema.optional(Schema.UUID),
  since: Schema.Number,
  remindersAt: Schema.Number,
  seqs: Schema.Record({ key: Schema.String, value: Schema.Number }),
});
export type NoticeCursor = typeof NoticeCursor.Type;

const Encoded = Schema.compose(
  Schema.StringFromBase64Url,
  Schema.parseJson(NoticeCursor)
);

export const encodeNoticeCursor = Schema.encodeSync(Encoded);

export const decodeNoticeCursor = (value: string | null | undefined) =>
  value === null || value === undefined
    ? Option.none<NoticeCursor>()
    : Schema.decodeUnknownOption(Encoded)(value);

export const freshCursor = (now: number): NoticeCursor => ({
  since: now,
  remindersAt: 0,
  seqs: {},
});
