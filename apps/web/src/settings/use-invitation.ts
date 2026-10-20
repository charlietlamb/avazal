import { queryOptions, useMutation, useQuery } from "@tanstack/react-query";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { AuthRequestError, authClient, unwrap } from "@/lib/auth-client";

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

const goToInbox = () => window.location.assign("/inbox");

export const invitationProblem = (error: unknown) =>
  error instanceof AuthRequestError
    ? error.message
    : "This invitation couldn't be loaded.";

export function useInvitation(invitationId: string) {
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
  const failed = accept.error ?? decline.error;
  return {
    query,
    accept: () => accept.mutate(),
    decline: () => decline.mutate(),
    accepting: accept.isPending,
    declining: decline.isPending,
    problem: failed ? invitationProblem(failed) : null,
  };
}
