import type { DomainHealth } from "@avazal/schema/deliverability";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { INLINE_ERRORS } from "@/errors/error-policy";
import {
  recheckDomain,
  setUpPostmaster,
  setWarmUp,
} from "@/settings/sending-health-api";
import { sendingHealthQuery } from "@/settings/settings-queries";

const replaceDomain =
  (fresh: DomainHealth) => (domains: readonly DomainHealth[] | undefined) =>
    domains?.map((health) => (health.domain === fresh.domain ? fresh : health));

export function useSendingHealthActions() {
  const queryClient = useQueryClient();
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
  const warmUp = useMutation({
    mutationFn: setWarmUp,
    meta: INLINE_ERRORS,
    onSuccess: (fresh) =>
      queryClient.setQueryData(
        sendingHealthQuery.queryKey,
        replaceDomain(fresh)
      ),
  });
  return { recheck, postmaster, warmUp };
}
