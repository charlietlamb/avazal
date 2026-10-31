import { chatSyncState } from "@avazal/db/schema";
import { sql } from "drizzle-orm";
import type { ChatChange } from "../domain/changes";
import type { ApplyContext } from "./apply-context";

export const conversationSyncResource = (conversationId: string) =>
  `conversation:${conversationId}`;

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
    .insert(chatSyncState)
    .values(
      conversationIds.map((conversationId) => ({
        workspaceId: context.workspaceId,
        resource: conversationSyncResource(conversationId),
        organizationId: context.organizationId,
        liveSince: context.now,
        updatedAt: context.now,
      }))
    )
    .onConflictDoUpdate({
      target: [chatSyncState.workspaceId, chatSyncState.resource],
      set: {
        liveSince: sql`coalesce(${chatSyncState.liveSince}, excluded.live_since)`,
      },
    });
};
