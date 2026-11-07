import type { OrganizationSettings } from "@avazal/schema/organization";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { putAutoJoin } from "@/settings/api/settings-api";
import { organizationSettingsQuery } from "@/settings/api/settings-queries";
import {
  domainJoinError,
  domainJoinView,
} from "@/settings/members/domain-join";

export function useDomainJoin(settings: OrganizationSettings) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: putAutoJoin,
    meta: INLINE_ERRORS,
    onSuccess: (saved) =>
      queryClient.setQueryData(organizationSettingsQuery.queryKey, saved),
  });
  const view = domainJoinView(settings);
  return {
    view: {
      ...view,
      checked: mutation.isPending ? mutation.variables : view.checked,
      disabled: view.disabled || mutation.isPending,
    },
    error: mutation.isError
      ? domainJoinError(mutation.error, settings.eligibleDomain)
      : null,
    toggle: (enabled: boolean) => mutation.mutate(enabled),
  };
}
