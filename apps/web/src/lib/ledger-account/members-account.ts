import { parseOrganizationRole } from "@avazal/schema/access/org-permissions";
import type { AccountPort } from "@/ledger/api/contract/account";
import { authClient } from "@/lib/auth/auth-client";
import { AuthRequestError, unwrap } from "@/lib/auth/auth-result";
import { memberIdOfPerson } from "@/lib/ledger-account/member-id-of-person";
import { queryClient } from "@/query-client";
import {
  fullOrganizationQuery,
  getFullOrganization,
} from "@/settings/api/settings-queries";

type MembersAccount = Pick<
  AccountPort,
  "cancelInvitation" | "changeRole" | "invitations" | "inviteMember"
>;

const refreshOrganization = <Result>(result: Result): Result => {
  queryClient.invalidateQueries({ queryKey: fullOrganizationQuery.queryKey });
  return result;
};

const organization = async () => {
  const full = await getFullOrganization();
  if (full === null) {
    throw new AuthRequestError("No active workspace", 404);
  }
  return full;
};

export const membersAccount: MembersAccount = {
  cancelInvitation: async (invitationId) =>
    refreshOrganization(
      await unwrap(authClient.organization.cancelInvitation({ invitationId }))
    ),
  changeRole: async ({ personId, role }) => {
    const { members } = await organization();
    return refreshOrganization(
      await unwrap(
        authClient.organization.updateMemberRole({
          memberId: memberIdOfPerson(members, personId),
          role,
        })
      )
    );
  },
  invitations: async () =>
    (await organization()).invitations
      .filter((invitation) => invitation.status === "pending")
      .map(({ email, id, role }) => ({
        email,
        id,
        role: parseOrganizationRole(role ?? "member"),
      })),
  inviteMember: async ({ email, role }) =>
    refreshOrganization(
      await unwrap(authClient.organization.inviteMember({ email, role }))
    ),
};
