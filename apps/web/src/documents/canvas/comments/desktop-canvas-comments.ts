import type { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import { ReadCanvasComments } from "@avazal/schema/desktop/slack/slack-canvas-requests";
import type { CanvasComments } from "@avazal/schema/documents/canvas-comments";
import { askSlack } from "@/lib/desktop/ask-slack";
import { desktop } from "@/lib/desktop/desktop";

/* Inside the desktop app the threads are read through its Slack session; elsewhere this answers null and the server reads them. */
export const readCanvasComments = (
  workspaceId: ChatWorkspaceId,
  fileId: ExternalId
): Promise<CanvasComments | null> => {
  const call = desktop?.call;
  if (call === undefined) {
    return Promise.resolve(null);
  }
  return askSlack(call, new ReadCanvasComments({ workspaceId, fileId })).catch(
    () => null
  );
};
