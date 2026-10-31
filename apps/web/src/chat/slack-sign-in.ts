import type { WorkspaceConnection } from "@avazal/schema/chat-api";
import { fetchProfile } from "@/chat/directory-api";
import { desktop } from "@/lib/desktop";

const ownEmail = (connection: WorkspaceConnection) =>
  fetchProfile(connection.workspace.id, connection.account.memberId)
    .then((profile) => profile.member.email)
    .catch(() => null);

export const signInToSlack = async (
  connection: WorkspaceConnection,
  fresh = false
) => {
  if (desktop === null || connection.workspace.provider !== "slack") {
    return;
  }
  await desktop.invoke("signInSlack", {
    teamId: connection.workspace.externalId,
    domain: connection.workspace.domain,
    email: await ownEmail(connection),
    fresh,
  });
};
