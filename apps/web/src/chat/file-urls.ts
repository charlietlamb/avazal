import type { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat-ids";
import { workspacePath } from "@/chat/chat-http";

export const fileUrl = (
  workspaceId: ChatWorkspaceId,
  fileId: ExternalId,
  variant: "thumb" | "full"
) =>
  `${workspacePath(workspaceId)}/files/${encodeURIComponent(fileId)}?variant=${variant}`;
