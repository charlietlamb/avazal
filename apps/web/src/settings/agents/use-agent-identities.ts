import type {
  AgentIdentity,
  AgentIdentityId,
  IdentityAudience,
  IdentityScope,
} from "@avazal/schema/agents/identity";
import {
  HandleTaken,
  IdentityInvalid,
} from "@avazal/schema/agents/identity-api";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { apiErrorBody } from "@/lib/network/api";
import {
  formValues,
  type IdentityFormValues,
  toDraft,
  withoutOwnerPosting,
} from "@/settings/agents/identity-form-values";
import {
  createAgentIdentity,
  removeAgentIdentity,
  updateAgentIdentity,
} from "@/settings/api/agent-identities-api";
import {
  agentIdentitiesQuery,
  agentKeysQuery,
} from "@/settings/api/settings-queries";
import { agentDirectoryKey } from "@/tasks/agents/agent-directory";

const takenBody = apiErrorBody(HandleTaken);
const invalidBody = apiErrorBody(IdentityInvalid);

const useRefreshIdentities = () => {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({
        queryKey: agentIdentitiesQuery.queryKey,
      }),
      queryClient.invalidateQueries({ queryKey: agentKeysQuery.queryKey }),
      queryClient.invalidateQueries({ queryKey: agentDirectoryKey }),
    ]);
};

export function useAgentIdentities() {
  const identities = useQuery(agentIdentitiesQuery);
  const keys = useQuery(agentKeysQuery);
  const refresh = useRefreshIdentities();
  const remove = useMutation({
    mutationFn: removeAgentIdentity,
    meta: INLINE_ERRORS,
    onSettled: refresh,
  });
  const keyCount = (identityId: AgentIdentityId) =>
    (keys.data ?? []).filter((key) => key.identityId === identityId).length;
  return {
    identities,
    keyCount,
    remove: (identityId: AgentIdentityId) => remove.mutateAsync(identityId),
  };
}

const save = (
  identity: AgentIdentity | undefined,
  values: IdentityFormValues
) => {
  const draft = toDraft(values);
  if (identity === undefined) {
    const { enabled: _enabled, ...create } = draft;
    return createAgentIdentity(create);
  }
  return updateAgentIdentity({ identityId: identity.id, patch: draft });
};

export function useIdentityForm(
  identity: AgentIdentity | undefined,
  onSaved: (saved: AgentIdentity) => void
) {
  const refresh = useRefreshIdentities();
  const mutation = useMutation({
    mutationFn: (values: IdentityFormValues) => save(identity, values),
    meta: INLINE_ERRORS,
    onSettled: refresh,
    onSuccess: onSaved,
  });
  const [defaultValues] = useState(() => formValues(identity));
  const form = useAppForm({
    defaultValues,
    onSubmit: ({ value }) =>
      mutation.mutateAsync(value).then(
        () => undefined,
        () => undefined
      ),
  });
  const taken = takenBody(mutation.error);
  const failure = taken === null ? invalidBody(mutation.error)?.message : null;
  return {
    clearTaken: mutation.reset,
    failure:
      mutation.isError && taken === null
        ? (failure ?? "Try again in a moment.")
        : null,
    form,
    taken: taken?.field ?? null,
  };
}

export type IdentityForm = ReturnType<typeof useIdentityForm>["form"];

export const setModel = (
  form: IdentityForm,
  scope: IdentityScope,
  audience: IdentityAudience
) => {
  form.setFieldValue("scope", scope);
  form.setFieldValue("audience", audience);
  const { posting, postAsOwnerFallback } = withoutOwnerPosting(
    form.state.values
  );
  form.setFieldValue("posting", posting);
  form.setFieldValue("postAsOwnerFallback", postAsOwnerFallback);
};
