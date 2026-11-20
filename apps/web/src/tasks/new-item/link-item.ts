import type { ConversationId } from "@avazal/schema/chat/ids";
import type { WorkItem } from "@avazal/schema/tasks/work";
import { linkWorkDevelopment } from "@/tasks/api/work-development";
import { linkWorkDocument } from "@/tasks/api/work-documents";
import type { ItemDraft } from "@/tasks/new-item/item-draft";

export const hasLinks = (draft: ItemDraft) =>
  draft.development !== null || draft.documents.length > 0;

export const linkItem = async (
  work: WorkItem | undefined,
  draft: ItemDraft,
  conversationId: ConversationId,
  links = { development: linkWorkDevelopment, document: linkWorkDocument }
): Promise<boolean> => {
  if (!hasLinks(draft)) {
    return true;
  }
  if (work === undefined) {
    return false;
  }
  const { development } = draft;
  const results = await Promise.allSettled([
    ...(development === null
      ? []
      : [links.development(work.id, conversationId, development.url, null)]),
    ...draft.documents.map((id) => links.document(work.id, conversationId, id)),
  ]);
  return results.every((result) => result.status === "fulfilled");
};
