import type { AiSettings } from "@avazal/schema/mail-ai";
import { useAppForm } from "@avazal/ui/hooks/use-app-form";
import { useStore } from "@tanstack/react-form";
import { useState } from "react";

export function useInstructionsForm({
  settings,
  update,
}: {
  readonly settings: AiSettings;
  readonly update: (settings: AiSettings) => Promise<AiSettings>;
}) {
  const [failed, setFailed] = useState(false);
  const form = useAppForm({
    defaultValues: { instructions: settings.instructions },
    onSubmit: async ({ value }) => {
      setFailed(false);
      try {
        await update({ ...settings, instructions: value.instructions });
      } catch {
        setFailed(true);
      }
    },
  });
  const instructions = useStore(
    form.store,
    (state) => state.values.instructions
  );
  const submitting = useStore(form.store, (state) => state.isSubmitting);
  return {
    dirty: instructions !== settings.instructions,
    failed,
    form,
    instructions,
    submitting,
  };
}
