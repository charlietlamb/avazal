import type { OrganizationRole } from "@avazal/schema/access/org-permissions";
import {
  useMutation,
  useMutationState,
  useQueryClient,
} from "@tanstack/react-query";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { authClient, unwrap } from "@/lib/auth-client";
import type { InviteRole } from "@/settings/member-access";
import { fullOrganizationQuery } from "@/settings/settings-queries";

export interface MemberActions {
  readonly cancelInvite: (invitationId: string) => void;
  readonly changeRole: (
    memberId: string,
    role: OrganizationRole
  ) => Promise<unknown>;
  readonly invite: (email: string, role: InviteRole) => Promise<unknown>;
  readonly remove: (memberId: string) => Promise<unknown>;
}

const CANCEL_INVITE_KEY = [...fullOrganizationQuery.queryKey, "cancel-invite"];

export const useRevokingInvites = (): ReadonlySet<string> =>
  new Set(
    useMutationState({
      filters: { mutationKey: CANCEL_INVITE_KEY, status: "pending" },
      select: (mutation) => String(mutation.state.variables),
    })
  );

export function useMemberActions(): MemberActions {
  const queryClient = useQueryClient();
  const onSettled = () =>
    queryClient.invalidateQueries({ queryKey: fullOrganizationQuery.queryKey });
  const invite = useMutation({
    mutationFn: ({ email, role }: { email: string; role: InviteRole }) =>
      unwrap(authClient.organization.inviteMember({ email, role })),
    meta: INLINE_ERRORS,
    onSettled,
  });
  const cancelInvite = useMutation({
    mutationKey: CANCEL_INVITE_KEY,
    mutationFn: (invitationId: string) =>
      unwrap(authClient.organization.cancelInvitation({ invitationId })),
    onSettled,
  });
  const changeRole = useMutation({
    mutationFn: ({
      memberId,
      role,
    }: {
      memberId: string;
      role: OrganizationRole;
    }) => unwrap(authClient.organization.updateMemberRole({ memberId, role })),
    onSettled,
  });
  const remove = useMutation({
    mutationFn: (memberId: string) =>
      unwrap(
        authClient.organization.removeMember({ memberIdOrEmail: memberId })
      ),
    onSettled,
  });
  return {
    invite: (email, role) => invite.mutateAsync({ email, role }),
    cancelInvite: cancelInvite.mutate,
    changeRole: (memberId, role) => changeRole.mutateAsync({ memberId, role }),
    remove: remove.mutateAsync,
  };
}
