import type { ConversationId } from "@avazal/schema/chat/ids";
import type { WorkItem } from "@avazal/schema/tasks/work";
import { linkWorkDocument } from "@/tasks/api/work-documents";
import type { ItemDraft } from "@/tasks/new-item/item-draft";

export const hasLinks = (draft: ItemDraft) => draft.documents.length > 0;

export const linkItem = async (
  work: WorkItem | undefined,
  draft: ItemDraft,
  conversationId: ConversationId,
  link = linkWorkDocument
): Promise<boolean> => {
  if (!hasLinks(draft)) {
    return true;
  }
  if (work === undefined) {
    return false;
  }
  const results = await Promise.allSettled(
    draft.documents.map((id) => link(work.id, conversationId, id))
  );
  return results.every((result) => result.status === "fulfilled");
};
