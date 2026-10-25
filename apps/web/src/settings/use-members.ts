import type { OrganizationRole } from "@avazal/schema/access/org-permissions";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { INLINE_ERRORS } from "@/errors/error-policy";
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
  const options = {
    mutationFn: (run: () => Promise<unknown>) => run(),
    onSettled: refreshed,
  };
  const toasted = useMutation(options);
  const inline = useMutation({ ...options, meta: INLINE_ERRORS });
  return {
    invite: (email, role) =>
      inline.mutateAsync(() =>
        unwrap(authClient.organization.inviteMember({ email, role }))
      ),
    cancelInvite: (invitationId) =>
      toasted.mutateAsync(() =>
        unwrap(authClient.organization.cancelInvitation({ invitationId }))
      ),
    changeRole: (memberId, role) =>
      toasted.mutateAsync(() =>
        unwrap(authClient.organization.updateMemberRole({ memberId, role }))
      ),
    remove: (memberId) =>
      toasted.mutateAsync(() =>
        unwrap(
          authClient.organization.removeMember({ memberIdOrEmail: memberId })
        )
      ),
  };
}
