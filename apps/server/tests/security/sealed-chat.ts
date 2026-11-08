import { ChatMessages } from "@avazal/chat/repositories/sealing/sealed-tables";
import { SealedTables } from "@avazal/crypto/sealing/sealed-tables";
import { Effect } from "effect";

export const openedContent = (row: {
  readonly content: Uint8Array;
  readonly conversationId: string;
  readonly externalId: string;
  readonly workspaceId: string;
}) =>
  Effect.flatMap(SealedTables, (sealed) =>
    sealed.open(ChatMessages, [row])
  ).pipe(
    Effect.flatMap(([opened]) =>
      opened === undefined
        ? Effect.dieMessage("chat message content did not open")
        : Effect.succeed(opened.content)
    )
  );
