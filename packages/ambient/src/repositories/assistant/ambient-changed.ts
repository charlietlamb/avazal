import { notifyRealtime } from "@avazal/chat/repositories/members/presence";
import type { Database } from "@avazal/db/client";
import type { MessageRef } from "@avazal/schema/ambient/classification";
import {
  toConversationId,
  toExternalId,
  toWorkspaceId,
} from "@avazal/schema/chat/ids";
import { type Context, Effect } from "effect";

export const chatKey = (ref: MessageRef) => ({
  conversationId: toConversationId(ref.conversationId),
  messageId: toExternalId(ref.id),
});

export const ambientChanged = (
  db: Context.Tag.Service<typeof Database>,
  organizationId: string,
  workspaceId: string,
  ref: MessageRef
) =>
  Effect.promise(() =>
    notifyRealtime(db, organizationId, {
      _tag: "AmbientChanged",
      workspaceId: toWorkspaceId(workspaceId),
      ...chatKey(ref),
    })
  );
