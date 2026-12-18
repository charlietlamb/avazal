import { WORKSPACE_PATHS } from "@avazal/schema/public/workspace-path";
import { queryOptions, useMutation, useQuery } from "@tanstack/react-query";
import { wipeDeviceCache } from "@/data/device-cache/open-device-cache";
import { forgetUser } from "@/data/device-cache/remembered-user";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { authClient } from "@/lib/auth/auth-client";
import { unwrap } from "@/lib/auth/auth-result";
import { useSessionUser } from "@/lib/auth/auth-session-actions";
import { invitationProblem } from "@/settings/members/invitation-problem";

const ACTIVATION_FAILED = {
  title: "Couldn't open your workspace",
  description: "You've joined. Retry to open it.",
  switchAccount: false,
};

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
  const activate = useMutation({
    mutationFn: (organizationId: string) =>
      unwrap(authClient.organization.setActive({ organizationId })),
    meta: INLINE_ERRORS,
    onSuccess: async () => {
      forgetUser();
      await wipeDeviceCache();
      window.location.assign(WORKSPACE_PATHS.chat);
    },
  });
  const accept = useMutation({
    mutationFn: () =>
      unwrap(authClient.organization.acceptInvitation({ invitationId })),
    meta: INLINE_ERRORS,
    onSuccess: ({ member }) => activate.mutate(member.organizationId),
  });
  const decline = useMutation({
    mutationFn: () =>
      unwrap(authClient.organization.rejectInvitation({ invitationId })),
    meta: INLINE_ERRORS,
    onSuccess: () => window.location.assign("/"),
  });
  const organizationId = accept.data?.member.organizationId;
  const failed = query.error ?? accept.error ?? decline.error;
  const accepting = accept.isPending || activate.isPending;
  const problem = failed ? invitationProblem(failed, email) : null;
  return {
    invitation: query.data ?? null,
    loading: query.isPending,
    accept: () =>
      organizationId ? activate.mutate(organizationId) : accept.mutate(),
    acceptLabel: activate.isError ? "Retry" : "Accept and join",
    decline: organizationId ? undefined : () => decline.mutate(),
    accepting,
    declining: decline.isPending,
    problem: activate.isError ? ACTIVATION_FAILED : problem,
  };
}
