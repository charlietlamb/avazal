import { WORKSPACE_PATHS } from "@avazal/schema/public/workspace-path";
import { queryOptions, useMutation, useQuery } from "@tanstack/react-query";
import { wipeDeviceCache } from "@/data/device-cache/open-device-cache";
import { forgetUser } from "@/data/device-cache/remembered-user";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { authClient } from "@/lib/auth/auth-client";
import { unwrap } from "@/lib/auth/auth-result";
import { useSessionUser } from "@/lib/auth/auth-session-actions";
import { invitationProblem } from "@/settings/members/invitation-problem";

const invitationQuery = (invitationId: string) =>
  queryOptions({
    queryKey: ["invitation", invitationId],
    queryFn: () =>
      unwrap(
        authClient.organization.getInvitation({ query: { id: invitationId } })
      ),
    retry: false,
    meta: INLINE_ERRORS,
  });

export function useInvitation(invitationId: string) {
  const email = useSessionUser()?.email ?? null;
  const query = useQuery(invitationQuery(invitationId));
  const accept = useMutation({
    mutationFn: async () => {
      const { member } = await unwrap(
        authClient.organization.acceptInvitation({ invitationId })
      );
      await unwrap(
        authClient.organization.setActive({
          organizationId: member.organizationId,
        })
      );
    },
    meta: INLINE_ERRORS,
    onSuccess: async () => {
      forgetUser();
      await wipeDeviceCache();
      window.location.assign(WORKSPACE_PATHS.chat);
    },
  });
  const decline = useMutation({
    mutationFn: () =>
      unwrap(authClient.organization.rejectInvitation({ invitationId })),
    meta: INLINE_ERRORS,
    onSuccess: () => window.location.assign("/"),
  });
  const failed = query.error ?? accept.error ?? decline.error;
  return {
    invitation: query.data ?? null,
    loading: query.isPending,
    accept: () => accept.mutate(),
    decline: () => decline.mutate(),
    accepting: accept.isPending,
    declining: decline.isPending,
    problem: failed ? invitationProblem(failed, email) : null,
  };
}
