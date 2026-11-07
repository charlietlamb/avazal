import type {
  ImportedHistory,
  ImportedMessage,
} from "@avazal/chat/ports/chat-provider-types";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { Duration, Option } from "effect";

export const CLOCK_SKEW = Duration.minutes(5);

export const notAfter = (message: ImportedMessage, latestMillis: number) =>
  [message.sentMillis, message.editedMillis].every(
    (millis) => millis === undefined || millis <= latestMillis
  );

export const trustedImport = (
  message: ImportedMessage,
  memberId: string,
  liveSince: Option.Option<Date>
) =>
  message.authorId === memberId ||
  Option.match(liveSince, {
    onNone: () => true,
    onSome: (since) => message.sentMillis < since.getTime(),
  });

export const oldestId = (
  compare: ImportedHistory["compare"],
  messages: readonly ImportedMessage[]
) =>
  Option.fromNullable(
    messages.reduce<ExternalId | undefined>(
      (oldest, message) =>
        oldest === undefined || compare(message.id, oldest) < 0
          ? message.id
          : oldest,
      undefined
    )
  );
