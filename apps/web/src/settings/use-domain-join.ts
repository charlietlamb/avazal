import type { OrganizationSettings } from "@avazal/schema/organization";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { domainJoinError, domainJoinView } from "@/settings/domain-join";
import { putAutoJoin } from "@/settings/settings-api";
import { organizationSettingsQuery } from "@/settings/settings-queries";

export function useDomainJoin(settings: OrganizationSettings) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: putAutoJoin,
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
