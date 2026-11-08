import type { WorkspaceConnection } from "@avazal/schema/chat/api/workspaces";
import {
  clearConnectPending,
  connectPending,
} from "@/chat/connect/connect-pending";
import {
  refreshSlackImport,
  signInToSlack,
} from "@/chat/connect/slack-sign-in";
import { forgetUnavailableWorkspaceTabs } from "@/tabs/store/tab-store";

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
  refreshSlackImport();
  if (linking === null) {
    return;
  }
  for (const connection of added) {
    signInToSlack(connection).catch(IGNORE);
  }
};
