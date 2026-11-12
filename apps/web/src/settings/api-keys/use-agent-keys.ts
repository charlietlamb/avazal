import type {
  AgentKeyId,
  CreatedAgentKey,
} from "@avazal/schema/agents/agent-keys";
import type { AgentScope } from "@avazal/schema/agents/agent-scopes";
import type { AgentIdentity } from "@avazal/schema/agents/identity";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { createIdentityKey } from "@/settings/api/agent-identities-api";
import { createAgentKey, revokeAgentKey } from "@/settings/api/agent-keys-api";
import { agentKeysQuery } from "@/settings/api/settings-queries";
import { DEFAULT_SCOPES } from "@/settings/api-keys/agent-scope-options";

export const EXPIRY_OPTIONS = [
  { value: "never", label: "Never" },
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
  { value: "365", label: "1 year" },
];

const expiresInDays = (value: string) =>
  value === "never" ? {} : { expiresInDays: Number(value) };

const useRefreshKeys = () => {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({ queryKey: agentKeysQuery.queryKey });
};

export function useAgentKeys() {
  const query = useQuery(agentKeysQuery);
  const refresh = useRefreshKeys();
  const revoke = useMutation({
    mutationFn: revokeAgentKey,
    meta: INLINE_ERRORS,
    onSettled: refresh,
  });
  return {
    query,
    revoke: (keyId: AgentKeyId) => revoke.mutateAsync(keyId),
  };
}

const createFor =
  (identity: AgentIdentity | undefined) =>
  (body: Parameters<typeof createAgentKey>[0]) =>
    identity === undefined
      ? createAgentKey(body)
      : createIdentityKey({ identityId: identity.id, body });

export function useCreateAgentKey(identity?: AgentIdentity) {
  const refresh = useRefreshKeys();
  const create = useMutation({
    mutationFn: createFor(identity),
    meta: INLINE_ERRORS,
    onSettled: refresh,
  });
  const form = useAppForm({
    defaultValues: {
      name: identity === undefined ? "" : `${identity.name} key`,
      expiry: "90",
      scopes: [...(identity?.permissions ?? DEFAULT_SCOPES)] as AgentScope[],
    },
    onSubmit: ({ value }) =>
      create
        .mutateAsync({
          name: value.name.trim(),
          scopes: value.scopes,
          ...expiresInDays(value.expiry),
        })
        .catch(() => undefined),
  });
  return {
    created: create.data as CreatedAgentKey | undefined,
    failure: create.isError ? "Try again in a moment." : null,
    form,
    reset: () => {
      create.reset();
      form.reset();
    },
  };
}
