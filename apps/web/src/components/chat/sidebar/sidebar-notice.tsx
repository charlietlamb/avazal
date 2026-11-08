import type { SidebarRow } from "@avazal/schema/chat/api/read";
import type { WorkspaceConnection } from "@avazal/schema/chat/api/workspaces";
import { useEffect } from "react";
import {
  prepareSlackSignIn,
  signInToSlack,
} from "@/chat/connect/slack-sign-in";
import { useSlackSession } from "@/chat/connect/use-slack-session";
import {
  historyCount,
  recentCount,
  type WorkspaceState,
} from "@/chat/workspace/workspace-state";
import { FullSyncProgress } from "@/components/chat/connect/full-sync-progress";
import { SidebarDisconnectedCard } from "@/components/chat/sidebar/sidebar-disconnected-card";
import { SidebarFullSync } from "@/components/chat/sidebar/sidebar-full-sync";
import { SidebarSyncStrip } from "@/components/chat/sidebar/sidebar-sync-strip";

export function SidebarNotice({
  connection,
  rows,
  state,
}: {
  readonly connection: WorkspaceConnection;
  readonly rows: readonly SidebarRow[];
  readonly state: WorkspaceState;
}) {
  const session = useSlackSession(connection.workspace.id);
  const needsSignIn =
    session === "signed_out" || session === "account_mismatch";
  useEffect(() => {
    if (session === "signed_out") {
      prepareSlackSignIn(connection);
    }
  }, [session, connection]);
  if (state === "disconnected") {
    return <SidebarDisconnectedCard provider={connection.workspace.provider} />;
  }
  if (needsSignIn) {
    return (
      <SidebarFullSync
        reason={session}
        signIn={() => signInToSlack(connection, session === "account_mismatch")}
      />
    );
  }
  if (state === "connecting" || state === "syncing") {
    return (
      <SidebarSyncStrip
        count={recentCount(connection, rows)}
        label="Loading recent messages"
      />
    );
  }
  if (state === "importing") {
    return (
      <FullSyncProgress
        count={historyCount(connection)}
        fullSync={session === "ok"}
      />
    );
  }
  return null;
}
