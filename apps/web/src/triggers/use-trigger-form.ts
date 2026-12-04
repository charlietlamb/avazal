import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { useNavigate } from "@tanstack/react-router";
import { draftOf, type TriggerValues } from "@/triggers/trigger-draft";
import { saveFailure, useSaveTrigger } from "@/triggers/triggers-queries";

export function useTriggerForm({
  id,
  values,
}: {
  readonly id: TriggerId | null;
  readonly values: TriggerValues;
}) {
  const navigate = useNavigate();
  const save = useSaveTrigger(id);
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
          return navigate({ to: "/w/settings/triggers" });
        },
        () => undefined
      );
    },
  });
  return { failure: saveFailure(save), form };
}
