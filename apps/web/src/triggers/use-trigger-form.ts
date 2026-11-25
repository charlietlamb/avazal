import type { Trigger } from "@avazal/schema/ambient/triggers/trigger";
import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Schema } from "effect";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { apiErrorBody } from "@/lib/network/api";
import { draftOf, type TriggerValues } from "@/triggers/trigger-draft";
import { createTrigger, updateTrigger } from "@/triggers/triggers-api";
import { useTriggerCache } from "@/triggers/triggers-queries";

const refusal = apiErrorBody(Schema.Struct({ message: Schema.String }));

export function useTriggerForm({
  id,
  values,
}: {
  readonly id: TriggerId | null;
  readonly values: TriggerValues;
}) {
  const cache = useTriggerCache();
  const navigate = useNavigate();
  const save = useMutation({
    mutationFn: (draft: NonNullable<ReturnType<typeof draftOf>>) =>
      id === null ? createTrigger(draft) : updateTrigger(id, draft),
    meta: INLINE_ERRORS,
    onSuccess: (saved: Trigger) => cache.put(saved),
  });
  const form = useAppForm({
    defaultValues: values,
    onSubmit: async ({ formApi, value }) => {
      const draft = draftOf(value);
      if (draft === null) {
        return;
      }
      await save.mutateAsync(draft).then(
        () => {
          formApi.reset(value);
          return navigate({ to: "/settings/triggers" });
        },
        () => undefined
      );
    },
  });
  return {
    failure: save.isError
      ? (refusal(save.error)?.message ?? "Couldn't save. Try again.")
      : null,
    form,
  };
}
