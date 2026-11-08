import { compareTs } from "@avazal/slack/mapping/ts";
import { Option, Schema } from "effect";

const MessageTs = Schema.Struct({ ts: Schema.String });

const decodeMessageTs = Schema.decodeUnknownOption(MessageTs);

export const tsOrEpoch = (ts: string | null | undefined) => ts || "0";

export const newestTs = (
  messages: readonly unknown[],
  fallback: string | null
) =>
  messages.reduce<string | null>(
    (newest, message) =>
      Option.match(decodeMessageTs(message), {
        onNone: () => newest,
        onSome: ({ ts }) =>
          newest === null || compareTs(ts, tsOrEpoch(newest)) > 0 ? ts : newest,
      }),
    fallback
  );
