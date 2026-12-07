import type { AccountPort } from "@/ledger/api/contract/account";
import { sample } from "@/ledger/api/ledger";

export const sampleAccount: AccountPort = {
  cancelInvitation: (id) => sample("invites.cancel", { id }),
  changeRole: ({ personId, role }) =>
    sample("members.update", { id: personId, role }),
  createWorkspace: () => Promise.resolve(),
  currentSession: () => sample("auth.getSession", {}),
  invitations: async () => (await sample("invites.list", {})).items,
  inviteMember: (input) => sample("members.invite", input),
  joinDomain: async () => {
    const workspace = await sample("workspace.get", {});
    return {
      canManage: true,
      domain: workspace.joinDomain,
      enabled: workspace.joinByDomain,
    };
  },
  listWorkspaces: () => Promise.resolve([]),
  renameUser: (name) => sample("auth.updateUser", { name }),
  renameWorkspace: (name) => sample("workspace.update", { name }),
  revokeOtherSessions: () => sample("auth.revokeOtherSessions", {}),
  revokeSession: (token) => sample("auth.revokeSession", { token }),
  sessions: () => sample("auth.listSessions", {}),
  switchWorkspace: () => Promise.resolve(),
  setJoinByDomain: (joinByDomain) =>
    sample("workspace.update", { joinByDomain }),
};
