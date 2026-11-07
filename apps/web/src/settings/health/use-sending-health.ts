import type { DomainHealth } from "@avazal/schema/mail/sending/deliverability";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { INLINE_ERRORS } from "@/errors/error-policy";
import {
  recheckDomain,
  setUpPostmaster,
  setWarmUp,
} from "@/settings/api/sending-health-api";
import { sendingHealthQuery } from "@/settings/api/settings-queries";

const replaceDomain =
  (fresh: DomainHealth) => (domains: readonly DomainHealth[] | undefined) =>
    domains?.map((health) => (health.domain === fresh.domain ? fresh : health));

const replaceChecked =
  (results: readonly PromiseSettledResult<DomainHealth>[]) =>
  (domains: readonly DomainHealth[] | undefined) =>
    results.reduce(
      (current, result) =>
        result.status === "fulfilled"
          ? replaceDomain(result.value)(current)
          : current,
      domains
    );

const recheckAll = (domains: readonly string[]) =>
  Promise.allSettled(domains.map(recheckDomain));

export function useSendingHealthActions() {
  const queryClient = useQueryClient();
  const recheck = useMutation({
    mutationFn: recheckAll,
    meta: INLINE_ERRORS,
    onSuccess: (results) =>
      queryClient.setQueryData(
        sendingHealthQuery.queryKey,
        replaceChecked(results)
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
