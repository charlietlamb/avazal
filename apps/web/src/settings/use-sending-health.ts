import type { DomainHealth } from "@avazal/schema/deliverability";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { recheckDomain, setUpPostmaster } from "@/settings/sending-health-api";
import { sendingHealthQuery } from "@/settings/settings-queries";

const replaceDomain =
  (fresh: DomainHealth) => (domains: readonly DomainHealth[] | undefined) =>
    domains?.map((health) => (health.domain === fresh.domain ? fresh : health));

export function useSendingHealth() {
  const queryClient = useQueryClient();
  const query = useQuery(sendingHealthQuery);
  const recheck = useMutation({
    mutationFn: recheckDomain,
    meta: INLINE_ERRORS,
    onSuccess: (fresh) =>
      queryClient.setQueryData(
        sendingHealthQuery.queryKey,
        replaceDomain(fresh)
      ),
  });
  const postmaster = useMutation({
    mutationFn: setUpPostmaster,
    meta: INLINE_ERRORS,
    onSuccess: (fresh) =>
      queryClient.setQueryData(
        sendingHealthQuery.queryKey,
        replaceDomain(fresh)
      ),
  });
  return { query, recheck, postmaster };
}
