import { queryOptions, useMutation, useQuery } from "@tanstack/react-query";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { authClient } from "@/lib/auth-client";
import { unwrap } from "@/lib/auth-result";
import { useSessionUser } from "@/lib/auth-session-actions";
import { invitationProblem } from "@/settings/invitation-problem";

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

const goToInbox = () => window.location.assign("/");

export function useInvitation(invitationId: string) {
  const email = useSessionUser()?.email ?? null;
  const query = useQuery(invitationQuery(invitationId));
  const accept = useMutation({
    mutationFn: () =>
      unwrap(authClient.organization.acceptInvitation({ invitationId })),
    meta: INLINE_ERRORS,
    onSuccess: goToInbox,
  });
  const decline = useMutation({
    mutationFn: () =>
      unwrap(authClient.organization.rejectInvitation({ invitationId })),
    meta: INLINE_ERRORS,
    onSuccess: goToInbox,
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
