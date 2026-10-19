import type { SmartLabelInput } from "@avazal/schema/mail-ai";
import { useMutation } from "@tanstack/react-query";
import type {
  LabelEditTarget,
  LabelSettingsActions,
} from "@/labels/label-settings-state";

interface SaveInput {
  readonly input: SmartLabelInput;
  readonly target: LabelEditTarget;
}

export function useLabelSave(actions: LabelSettingsActions) {
  const mutation = useMutation({
    mutationFn: ({ target, input }: SaveInput) => actions.save(target, input),
    onSuccess: (label) => actions.edit(label.id),
  });
  return {
    error: mutation.error,
    savedId: mutation.data?.id ?? null,
    save: (target: LabelEditTarget, input: SmartLabelInput) =>
      mutation.mutateAsync({ target, input }).then(
        () => undefined,
        () => undefined
      ),
    reset: mutation.reset,
  };
}
