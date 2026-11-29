import { chatConversation } from "@avazal/db/schema";
import { and, inArray, isNull } from "drizzle-orm";
import type { ChatChange } from "../../domain/changes";
import type { ApplyContext } from "./apply-context";

export const markLiveMessages = async (
  context: ApplyContext,
  changes: readonly ChatChange[]
) => {
  const conversationIds = [
    ...new Set(
      changes.flatMap((change) => {
        if (change._tag !== "MessageUpserted") {
          return [];
        }
        const id = context.conversations.get(change.conversationId);
        return id === undefined ? [] : [id];
      })
    ),
  ];
  if (conversationIds.length === 0) {
    return;
  }
  await context.tx
    .update(chatConversation)
    .set({ liveSince: context.now })
    .where(
      and(
        inArray(chatConversation.id, conversationIds),
        isNull(chatConversation.liveSince)
      )
    );
};
