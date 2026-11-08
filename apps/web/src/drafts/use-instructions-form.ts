import type { AiSettings } from "@avazal/schema/mail/ai";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { useStore } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import {
  AI_SETTINGS_SCOPE,
  type DraftSettingsActions,
} from "@/drafts/draft-settings-state";
import { INLINE_ERRORS } from "@/errors/error-policy";

export function useInstructionsForm({
  settings,
  update,
}: {
  readonly settings: AiSettings;
  readonly update: DraftSettingsActions["update"];
}) {
  const save = useMutation({
    mutationFn: (instructions: string) => update({ instructions }),
    meta: INLINE_ERRORS,
    scope: AI_SETTINGS_SCOPE,
  });
  const form = useAppForm({
    defaultValues: { instructions: settings.instructions },
    onSubmit: ({ value }) =>
      save.mutateAsync(value.instructions).catch(() => undefined),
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
