import type {
  ConnectInput,
  Connection,
} from "@avazal/schema/agents/connections/connection";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import type { AgentConnectionId } from "@avazal/schema/agents/runs/ids";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Redacted } from "effect";
import { failureMessage } from "@/agents/agent-failure";
import {
  authorizeConnection,
  connectCredential,
  removeCredential,
} from "@/agents/agents-api";
import { runKeys } from "@/agents/agents-queries";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { agentDirectoryKey } from "@/tasks/agents/agent-directory";

const useRefreshCredentials = () => {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: runKeys.credentials() }),
      queryClient.invalidateQueries({ queryKey: agentDirectoryKey }),
    ]);
};

export function useRemoveCredential() {
  const refresh = useRefreshCredentials();
  const remove = useMutation({
    mutationFn: removeCredential,
    meta: INLINE_ERRORS,
    onSettled: refresh,
  });
  return (id: AgentConnectionId) => remove.mutateAsync(id);
}

export const useConnect = (
  onConnected: (connection: Connection) => unknown
) => {
  const refresh = useRefreshCredentials();
  const mutation = useMutation({
    mutationFn: connectCredential,
    meta: INLINE_ERRORS,
    onSettled: refresh,
    onSuccess: onConnected,
  });
  return {
    failure: mutation.isError ? failureMessage(mutation.error) : null,
    pending: mutation.isPending,
    submit: (input: ConnectInput) =>
      mutation.mutateAsync(input).then(
        () => undefined,
        () => undefined
      ),
  };
};

export function useConnectForm(
  onConnected: (connection: Connection) => unknown,
  shared: boolean
) {
  const { failure, submit } = useConnect(onConnected);
  const form = useAppForm({
    defaultValues: { shared, key: "" },
    onSubmit: ({ value }) =>
      submit({ _tag: "PasteKey", key: value.key.trim(), shared: value.shared }),
  });
  return { failure, form };
}

export function useRoutineForm(
  onConnected: (connection: Connection) => unknown
) {
  const { failure, submit } = useConnect(onConnected);
  const form = useAppForm({
    defaultValues: { fireUrl: "", token: "" },
    onSubmit: ({ value }) =>
      submit({
        _tag: "PasteRoutine",
        fireUrl: value.fireUrl.trim(),
        token: Redacted.make(value.token.trim()),
      }),
  });
  return { failure, form };
}

export function useAuthorize() {
  const mutation = useMutation({
    mutationFn: authorizeConnection,
    meta: INLINE_ERRORS,
  });
  return async (harness: HarnessId) => {
    const tab = window.open("", "_blank");
    try {
      const { url } = await mutation.mutateAsync({
        provider: HARNESS_INFO[harness].provider,
        shared: false,
      });
      if (tab !== null) {
        tab.opener = null;
        tab.location.href = url;
      }
      return url;
    } catch (error) {
      tab?.close();
      throw new Error(failureMessage(error));
    }
  };
}
