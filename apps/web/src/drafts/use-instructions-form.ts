import type { AiSettings } from "@avazal/schema/mail-ai";
import { useAppForm } from "@avazal/ui/hooks/use-app-form";
import { useStore } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import { INLINE_ERRORS } from "@/errors/error-policy";

export function useInstructionsForm({
  settings,
  update,
}: {
  readonly settings: AiSettings;
  readonly update: (settings: AiSettings) => Promise<AiSettings>;
}) {
  const save = useMutation({ mutationFn: update, meta: INLINE_ERRORS });
  const form = useAppForm({
    defaultValues: { instructions: settings.instructions },
    onSubmit: ({ value }) =>
      save
        .mutateAsync({ ...settings, instructions: value.instructions })
        .catch(() => undefined),
  });
  const instructions = useStore(
    form.store,
    (state) => state.values.instructions
  );
  const submitting = useStore(form.store, (state) => state.isSubmitting);
  return {
    dirty: instructions !== settings.instructions,
    failed: save.isError,
    form,
    instructions,
    submitting,
  };
}
