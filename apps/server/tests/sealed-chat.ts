import { Keyring } from "@avazal/crypto/keyring";
import { chatScope } from "@avazal/crypto/scope";
import { cellAad, sealedJson } from "@avazal/crypto/sealed-column";
import { RichText } from "@avazal/schema/chat-rich-text";
import { Effect } from "effect";

const content = sealedJson(RichText);

export const openedContent = (row: {
  readonly content: Uint8Array;
  readonly conversationId: string;
  readonly externalId: string;
  readonly workspaceId: string;
}) =>
  Effect.gen(function* () {
    const keys = yield* (yield* Keyring).forScope(chatScope(row.workspaceId));
    return content.open(
      keys,
      cellAad(
        "chat_messages",
        "content",
        `${row.conversationId}/${row.externalId}`
      ),
      row.content
    );
  });
