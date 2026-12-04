import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { WORKSPACE_PATHS } from "@avazal/schema/public/workspace-path";
import { taskItemParam } from "@/chat/surfaces/task-item";

export interface ItemLinkTarget {
  readonly conversationId: ConversationId;
  readonly fileId: ExternalId;
  readonly itemId: ExternalId;
}

export const avazalItemLink = (
  origin: string,
  workspace: string | undefined,
  target: ItemLinkTarget
) => {
  const params = new URLSearchParams({
    ...(workspace === undefined ? {} : { workspace }),
    conversation: target.conversationId,
    panel: `list:${target.fileId}`,
    item: taskItemParam({ fileId: target.fileId, itemId: target.itemId }),
  });
  return `${origin}${WORKSPACE_PATHS.chat}?${params.toString()}`;
};

export const slackItemLink = (
  domain: string | null,
  teamId: string,
  fileId: ExternalId,
  itemId: ExternalId
) =>
  `https://${domain ?? "app"}.slack.com/lists/${teamId}/${fileId}?record_id=${itemId}`;
