import { authClient } from "@/lib/auth/auth-client";

export const useActiveWorkspaceName = (): string | null => {
  const organizations = authClient.useListOrganizations().data ?? [];
  const activeId = authClient.useSession().data?.session.activeOrganizationId;
  return (
    organizations.find((organization) => organization.id === activeId)?.name ??
    null
  );
};
