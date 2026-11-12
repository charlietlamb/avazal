import { Option, Schema } from "effect";

const SEEN_LIMIT = 200;

export const InboxCursor = Schema.Struct({
  seqs: Schema.Record({ key: Schema.String, value: Schema.Number }),
  seen: Schema.Array(Schema.String),
});
export type InboxCursor = typeof InboxCursor.Type;

const Encoded = Schema.compose(
  Schema.StringFromBase64Url,
  Schema.parseJson(InboxCursor)
);

export const encodeInboxCursor = Schema.encodeSync(Encoded);

export const decodeInboxCursor = (value: string | undefined) =>
  value === undefined
    ? Option.none<InboxCursor>()
    : Schema.decodeUnknownOption(Encoded)(value);

export const remember = (
  seen: readonly string[],
  ids: readonly string[]
): readonly string[] => [...new Set([...seen, ...ids])].slice(-SEEN_LIMIT);
