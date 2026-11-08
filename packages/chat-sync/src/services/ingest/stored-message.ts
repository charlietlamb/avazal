import type { ChatLookupsShape } from "@avazal/chat/repositories/chat-lookups";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { Effect, Option } from "effect";
import {
  type ConversationWriter,
  WriteNotFound,
} from "../writes/write-context";

export const storedMessage =
  (lookups: ChatLookupsShape) =>
  (writer: ConversationWriter, messageId: ExternalId) =>
    lookups
      .message(writer.viewer.accountId, writer.conversationId, messageId)
      .pipe(
        Effect.flatMap(
          Option.match({
            onNone: () => Effect.fail(new WriteNotFound()),
            onSome: Effect.succeed,
          })
        )
      );
