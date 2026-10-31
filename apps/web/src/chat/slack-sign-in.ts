import type { WorkspaceConnection } from "@avazal/schema/chat-api";
import type { QueryClient } from "@tanstack/react-query";
import { sidebarQuery } from "@/chat/chat-queries";
import { desktop } from "@/lib/desktop";

const ownEmail = async (
  queryClient: QueryClient,
  connection: WorkspaceConnection
) => {
  const sidebar = await queryClient
    .fetchQuery(sidebarQuery(connection.workspace.id))
    .catch(() => null);
  return (
    sidebar?.members.find(
      (member) => member.externalId === connection.account.memberId
    )?.email ?? null
  );
};

export const signInToSlack = async (
  queryClient: QueryClient,
  connection: WorkspaceConnection,
  fresh = false
) => {
  if (desktop === null || connection.workspace.provider !== "slack") {
    return;
  }
  await desktop.invoke("signInSlack", {
    teamId: connection.workspace.externalId,
    domain: connection.workspace.domain,
    email: await ownEmail(queryClient, connection),
    fresh,
  });
};
