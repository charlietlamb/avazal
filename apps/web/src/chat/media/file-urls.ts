import type { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import { workspacePath } from "@/chat/api/chat-http";

/* Bumped when cached file bodies may be wrong: Slack sign-in pages were once served as images and cached for a week. */
const FILE_CACHE_VERSION = 2;

export const fileUrl = (
  workspaceId: ChatWorkspaceId,
  fileId: ExternalId,
  variant: "thumb" | "full"
) =>
  `${workspacePath(workspaceId)}/files/${encodeURIComponent(fileId)}?variant=${variant}&v=${FILE_CACHE_VERSION}`;
