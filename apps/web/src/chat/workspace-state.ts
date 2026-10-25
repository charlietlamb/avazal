import type { WorkspaceConnection } from "@avazal/schema/chat-api";

export type WorkspaceState = "connecting" | "syncing" | "disconnected" | "live";

export const workspaceState = (
  connection: WorkspaceConnection
): WorkspaceState => {
  if (
    connection.workspace.status === "disconnected" ||
    connection.account.status !== "active"
  ) {
    return "disconnected";
  }
  if (connection.workspace.status === "connecting") {
    return "connecting";
  }
  const { sync } = connection;
  return sync !== null && sync.backfilled < sync.conversations
    ? "syncing"
    : "live";
};

export const isSyncing = (connection: WorkspaceConnection) => {
  const state = workspaceState(connection);
  return state === "connecting" || state === "syncing";
};

export const selectConnection = (
  connections: readonly WorkspaceConnection[],
  workspaceId: string | undefined
): WorkspaceConnection | null =>
  connections.find((connection) => connection.workspace.id === workspaceId) ??
  connections[0] ??
  null;
