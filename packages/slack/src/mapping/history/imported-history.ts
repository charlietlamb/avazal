import type {
  ImportedHistory,
  ImportedMessage,
} from "@avazal/chat/ports/chat-provider-types";
import { ExternalId } from "@avazal/schema/chat/ids";
import { Option, Schema } from "effect";
import { SlackMessage } from "../../schemas/messages/message";
import { compareTs, isTs, tsToDate } from "../ts";
import { historyChanges } from "./from-history";

const decodeMessage = Schema.decodeUnknownOption(SlackMessage);

const millisOf = (ts: string) => tsToDate(ts).getTime();

export const importedHistory = (
  conversationId: ExternalId,
  raw: readonly unknown[]
): ImportedHistory => {
  const sources = new WeakMap<ImportedMessage, SlackMessage>();
  const messages = raw.flatMap((value): readonly ImportedMessage[] =>
    Option.match(decodeMessage(value), {
      onNone: () => [],
      onSome: (message) => {
        if (!isTs(message.ts)) {
          return [];
        }
        const imported: ImportedMessage = {
          id: ExternalId.make(message.ts),
          authorId: message.user,
          sentMillis: millisOf(message.ts),
          editedMillis:
            message.edited === undefined
              ? undefined
              : millisOf(message.edited.ts),
        };
        sources.set(imported, message);
        return [imported];
      },
    })
  );
  return {
    messages,
    compare: compareTs,
    changes: (subset) =>
      historyChanges(
        conversationId,
        subset.flatMap((message) => sources.get(message) ?? [])
      ),
  };
};
