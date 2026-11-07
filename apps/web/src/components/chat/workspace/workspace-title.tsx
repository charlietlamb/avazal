import type { WorkspaceConnection } from "@avazal/schema/chat/api/workspaces";
import { ConnectWorkspaceTitle } from "@/components/chat/connect/connect-workspace-title";
import { WorkspaceMenu } from "@/components/chat/workspace/workspace-menu";

export function WorkspaceTitle({
  connection,
  connections,
  linking,
  waiting,
}: {
  readonly connection: WorkspaceConnection | null;
  readonly connections: readonly WorkspaceConnection[];
  readonly linking: boolean;
  readonly waiting: boolean;
}) {
  if (connection !== null) {
    return <WorkspaceMenu connection={connection} connections={connections} />;
  }
  return waiting ? (
    <span className="h-7" />
  ) : (
    <ConnectWorkspaceTitle linking={linking} />
  );
}
