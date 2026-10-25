import type { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat-ids";

export const fileUrl = (
  workspaceId: ChatWorkspaceId,
  fileId: ExternalId,
  variant: "thumb" | "full"
) =>
  `/v1/chat/workspaces/${workspaceId}/files/${encodeURIComponent(fileId)}?variant=${variant}`;
