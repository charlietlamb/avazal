import type { WorkspaceConnection } from "@avazal/schema/chat/api/workspaces";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { desktop } from "@/lib/desktop/desktop";

export interface SlackImporter {
  readonly history: (conversationId: ExternalId) => Promise<void>;
  readonly thread: (
    conversationId: ExternalId,
    rootId: ExternalId
  ) => Promise<void>;
}

export const slackImporter = (
  connection: WorkspaceConnection | null
): SlackImporter | null => {
  if (
    desktop === null ||
    connection === null ||
    connection.workspace.provider !== "slack"
  ) {
    return null;
  }
  const bridge = desktop;
  const workspaceId = connection.workspace.id;
  return {
    history: (conversationId) =>
      bridge
        .invoke("importSlackHistory", { workspaceId, conversationId })
        .catch(() => undefined),
    thread: (conversationId, rootId) =>
      bridge
        .invoke("importSlackThread", { workspaceId, conversationId, rootId })
        .catch(() => undefined),
  };
};
