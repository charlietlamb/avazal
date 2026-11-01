import { Option, Schema } from "effect";

const MessageTs = Schema.Struct({ ts: Schema.String });

const decodeMessageTs = Schema.decodeUnknownOption(MessageTs);

export const tsValue = (ts: string | null | undefined) => (ts ? Number(ts) : 0);

export const newestTs = (
  messages: readonly unknown[],
  fallback: string | null
) =>
  messages.reduce<string | null>(
    (newest, message) =>
      Option.match(decodeMessageTs(message), {
        onNone: () => newest,
        onSome: ({ ts }) =>
          newest === null || tsValue(ts) > tsValue(newest) ? ts : newest,
      }),
    fallback
  );
