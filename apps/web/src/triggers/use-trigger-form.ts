import type { TriggerId } from "@avazal/schema/ambient/triggers/trigger-id";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { useNavigate } from "@tanstack/react-router";
import type { TriggerValues } from "@/triggers/trigger-draft";
import { useTriggersBackend } from "@/triggers/triggers-backend";
import { saveFailure, useSaveTrigger } from "@/triggers/triggers-queries";

export function useTriggerForm({
  id,
  values,
}: {
  readonly id: TriggerId | null;
  readonly values: TriggerValues;
}) {
  const { draftOf, paths } = useTriggersBackend();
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
          return navigate({ to: paths.list });
        },
        () => undefined
      );
    },
  });
  return { failure: saveFailure(save), form };
}
