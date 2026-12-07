import { permits } from "@avazal/schema/access/org-permissions";
import { workspaceSlug } from "@avazal/schema/workspace-slug";
import type { AccountPort } from "@/ledger/api/contract/account";
import { authClient } from "@/lib/auth/auth-client";
import { unwrap } from "@/lib/auth/auth-result";
import { queryClient } from "@/query-client";
import {
  fetchOrganizationSettings,
  putAutoJoin,
} from "@/settings/api/settings-api";
import {
  fullOrganizationQuery,
  organizationSettingsQuery,
} from "@/settings/api/settings-queries";
import { brandDomain } from "@/settings/brand/brand-refresh";
import { domainJoinView } from "@/settings/members/domain-join";

type WorkspaceSettingsAccount = Pick<
  AccountPort,
  | "createWorkspace"
  | "joinDomain"
  | "listWorkspaces"
  | "renameWorkspace"
  | "setJoinByDomain"
  | "switchWorkspace"
>;

const switchWorkspace = (organizationId: string) =>
  unwrap(authClient.organization.setActive({ organizationId }));

export const workspaceSettingsAccount: WorkspaceSettingsAccount = {
  createWorkspace: async (name) => {
    const created = await unwrap(
      authClient.organization.create({
        keepCurrentActiveOrganization: true,
        name,
        slug: workspaceSlug(name),
      })
    );
    return switchWorkspace(created.id);
  },
  joinDomain: async () => {
    const settings = await fetchOrganizationSettings();
    return {
      canManage: permits(settings.role, { organization: ["update"] }),
      domain: brandDomain(settings),
      enabled: domainJoinView(settings).checked,
    };
  },
  listWorkspaces: async () =>
    (await unwrap(authClient.organization.list())).map(
      ({ id, logo, name }) => ({
        id,
        logo: logo ?? null,
        name,
      })
    ),
  renameWorkspace: async (name) => {
    await unwrap(authClient.organization.update({ data: { name } }));
    await queryClient.invalidateQueries({
      queryKey: fullOrganizationQuery.queryKey,
    });
  },
  switchWorkspace,
  setJoinByDomain: async (enabled) => {
    const saved = await putAutoJoin(enabled);
    queryClient.setQueryData(organizationSettingsQuery.queryKey, saved);
  },
};
