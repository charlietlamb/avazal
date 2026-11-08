import type { WorkspaceConnection } from "@avazal/schema/chat/api/workspaces";
import { fetchProfile } from "@/chat/api/directory-api";
import { authClient } from "@/lib/auth/auth-client";
import { desktop } from "@/lib/desktop/desktop";

const EMAIL_WAIT_MS = 1500;

const emails = new Map<string, Promise<string | null>>();

const prefetchSlackEmail = (connection: WorkspaceConnection) => {
  const key = `${connection.workspace.id}:${connection.account.memberId}`;
  const known = emails.get(key);
  if (known !== undefined) {
    return known;
  }
  const lookup = fetchProfile(
    connection.workspace.id,
    connection.account.memberId
  )
    .then((profile) => profile.member.email)
    .catch(() => {
      emails.delete(key);
      return null;
    });
  emails.set(key, lookup);
  return lookup;
};

export const prepareSlackSignIn = (connection: WorkspaceConnection) => {
  if (desktop === null || connection.workspace.provider !== "slack") {
    return;
  }
  prefetchSlackEmail(connection).catch(() => undefined);
  desktop
    .invoke("prepareSlackSignIn", connection.workspace.domain)
    .catch(() => undefined);
};

export const refreshSlackImport = () => {
  desktop?.invoke("refreshSlackImport", null).catch(() => undefined);
};

const accountEmail = () =>
  authClient
    .getSession()
    .then((result) => result.data?.user.email ?? null)
    .catch(() => null);

const ownEmail = async (connection: WorkspaceConnection) =>
  (await Promise.race([
    prefetchSlackEmail(connection),
    new Promise<null>((resolve) => setTimeout(resolve, EMAIL_WAIT_MS, null)),
  ])) ?? (await accountEmail());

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

export const turnOffFullSync = async (connection: WorkspaceConnection) => {
  if (desktop === null) {
    return;
  }
  await desktop.invoke("turnOffSlackFullSync", {
    workspaceId: connection.workspace.id,
    teamId: connection.workspace.externalId,
  });
};
