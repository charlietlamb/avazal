import type { CredentialView } from "@avazal/schema/agents/runs/credentials-api";
import type { RunSource, RunView } from "@avazal/schema/agents/runs/run";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { failureMessage } from "@/agents/agent-failure";
import { isUsable } from "@/agents/agent-labels";
import { startRun } from "@/agents/agents-api";
import { runKeys } from "@/agents/agents-queries";
import { INLINE_ERRORS } from "@/errors/error-policy";

export const NO_TARGET = "none";

interface NewRunValues {
  readonly bound: boolean;
  readonly credentialId: string;
  readonly prompt: string;
  readonly targetId: string;
  readonly title: string;
}

const toDraft = (
  value: NewRunValues,
  credential: CredentialView,
  source: RunSource
) => {
  const title = value.title.trim();
  return {
    credentialId: credential.id,
    targetId: value.targetId === NO_TARGET ? null : value.targetId,
    prompt: value.prompt.trim(),
    ...(title === "" ? {} : { title }),
    source,
    bound: value.bound && source._tag === "ChatThread",
  };
};

export function useNewRunForm({
  credentials,
  onStarted,
  prompt,
  source,
}: {
  readonly credentials: readonly CredentialView[];
  readonly onStarted: (run: RunView) => void;
  readonly prompt: string;
  readonly source: RunSource;
}) {
  const queryClient = useQueryClient();
  const usable = credentials.filter(isUsable);
  const mutation = useMutation({
    mutationFn: startRun,
    meta: INLINE_ERRORS,
    onSuccess: (run) => {
      queryClient
        .invalidateQueries({ queryKey: runKeys.list() })
        .catch(() => undefined);
      onStarted(run);
    },
  });
  const form = useAppForm({
    defaultValues: {
      bound: source._tag === "ChatThread",
      credentialId: usable[0]?.id ?? "",
      prompt,
      targetId: NO_TARGET,
      title: "",
    },
    onSubmit: ({ value }) => {
      const credential = usable.find(({ id }) => id === value.credentialId);
      return credential === undefined
        ? undefined
        : mutation.mutateAsync(toDraft(value, credential, source)).then(
            () => undefined,
            () => undefined
          );
    },
  });
  return {
    failure: mutation.isError ? failureMessage(mutation.error) : null,
    form,
    usable,
  };
}

export type NewRunForm = ReturnType<typeof useNewRunForm>["form"];
