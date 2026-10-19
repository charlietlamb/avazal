import type { OrganizationRole } from "@avazal/schema/organization";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { authClient, unwrap } from "@/lib/auth-client";
import type { InviteRole } from "@/settings/member-access";
import { fullOrganizationQuery } from "@/settings/settings-queries";

export interface MemberActions {
  readonly cancelInvite: (invitationId: string) => Promise<unknown>;
  readonly changeRole: (
    memberId: string,
    role: OrganizationRole
  ) => Promise<unknown>;
  readonly invite: (email: string, role: InviteRole) => Promise<unknown>;
  readonly remove: (memberId: string) => Promise<unknown>;
}

export function useMemberActions(): MemberActions {
  const queryClient = useQueryClient();
  const refreshed = () =>
    queryClient.invalidateQueries({ queryKey: fullOrganizationQuery.queryKey });
  const mutation = useMutation({
    mutationFn: (run: () => Promise<unknown>) => run(),
    onSettled: refreshed,
  });
  const run = (call: () => Promise<unknown>) => mutation.mutateAsync(call);
  return {
    invite: (email, role) =>
      run(() => unwrap(authClient.organization.inviteMember({ email, role }))),
    cancelInvite: (invitationId) =>
      run(() =>
        unwrap(authClient.organization.cancelInvitation({ invitationId }))
      ),
    changeRole: (memberId, role) =>
      run(() =>
        unwrap(authClient.organization.updateMemberRole({ memberId, role }))
      ),
    remove: (memberId) =>
      run(() =>
        unwrap(
          authClient.organization.removeMember({ memberIdOrEmail: memberId })
        )
      ),
  };
}
