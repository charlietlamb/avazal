import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import type { AgentCredentialId } from "@avazal/schema/agents/runs/ids";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { failureMessage } from "@/agents/agent-failure";
import { connectCredential, removeCredential } from "@/agents/agents-api";
import { runKeys } from "@/agents/agents-queries";
import { INLINE_ERRORS } from "@/errors/error-policy";

const useRefreshCredentials = () => {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({ queryKey: runKeys.credentials() });
};

export function useRemoveCredential() {
  const refresh = useRefreshCredentials();
  const remove = useMutation({
    mutationFn: removeCredential,
    meta: INLINE_ERRORS,
    onSettled: refresh,
  });
  return (id: AgentCredentialId) => remove.mutateAsync(id);
}

export function useConnectForm(onConnected: () => void) {
  const refresh = useRefreshCredentials();
  const mutation = useMutation({
    mutationFn: connectCredential,
    meta: INLINE_ERRORS,
    onSettled: refresh,
    onSuccess: onConnected,
  });
  const form = useAppForm({
    defaultValues: { harness: "capy" as HarnessId, key: "", shared: false },
    onSubmit: ({ value }) =>
      mutation
        .mutateAsync({ key: value.key.trim(), shared: value.shared })
        .then(
          () => undefined,
          () => undefined
        ),
  });
  return {
    failure: mutation.isError ? failureMessage(mutation.error) : null,
    form,
  };
}
