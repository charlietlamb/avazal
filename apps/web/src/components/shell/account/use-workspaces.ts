import { authClient } from "@/lib/auth/auth-client";

export const useWorkspaces = () => {
  const list = authClient.useListOrganizations();
  const activeId =
    authClient.useSession().data?.session.activeOrganizationId ?? null;
  const organizations = list.data ?? [];
  return {
    active:
      organizations.find((organization) => organization.id === activeId) ??
      null,
    activeId,
    organizations,
    pending: list.isPending,
  };
};
