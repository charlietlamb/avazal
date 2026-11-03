import type { WorkspaceConnection } from "@avazal/schema/chat-api";
import { clearConnectPending, connectPending } from "@/chat/connect-pending";
import { signInToSlack } from "@/chat/slack-sign-in";
import { desktop } from "@/lib/desktop";
import { forgetUnavailableWorkspaceTabs } from "@/tabs/tab-store";

const IGNORE = () => undefined;

const idsOf = (connections: readonly WorkspaceConnection[]) =>
  new Set(connections.map(({ workspace }) => workspace.id));

export const addedWorkspaces = (
  previous: readonly WorkspaceConnection[] | undefined,
  next: readonly WorkspaceConnection[]
): readonly WorkspaceConnection[] => {
  if (previous === undefined) {
    return [];
  }
  const known = idsOf(previous);
  return next.filter(({ workspace }) => !known.has(workspace.id));
};

export const noteWorkspaces = (
  previous: readonly WorkspaceConnection[] | undefined,
  next: readonly WorkspaceConnection[]
) => {
  forgetUnavailableWorkspaceTabs(idsOf(next));
  const added = addedWorkspaces(previous, next);
  if (added.length === 0) {
    return;
  }
  const linking = connectPending();
  clearConnectPending();
  desktop?.invoke("refreshSlackImport", null).catch(IGNORE);
  if (linking === null) {
    return;
  }
  for (const connection of added) {
    signInToSlack(connection).catch(IGNORE);
  }
};
