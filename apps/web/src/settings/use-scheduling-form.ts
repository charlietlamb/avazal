import type { SchedulingPreferences } from "@avazal/schema/scheduling";
import { useAppForm } from "@avazal/ui/hooks/use-app-form";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { putSchedulingPreferences } from "@/settings/scheduling-api";
import { preferencesProblem } from "@/settings/scheduling-form";
import { schedulingPreferencesQuery } from "@/settings/settings-queries";
import type { InlineSaveState } from "@/settings/use-inline-text-form";

export function useSchedulingForm(preferences: SchedulingPreferences) {
  const queryClient = useQueryClient();
  const [saveState, setSaveState] = useState<InlineSaveState>("idle");
  const form = useAppForm({
    defaultValues: preferences,
    validators: {
      onChange: ({ value }) => preferencesProblem(value) ?? undefined,
    },
    onSubmit: async ({ value, formApi }) => {
      setSaveState("idle");
      try {
        const saved = await putSchedulingPreferences(value);
        queryClient.setQueryData(schedulingPreferencesQuery.queryKey, saved);
        formApi.reset(saved);
        setSaveState("saved");
      } catch {
        setSaveState("failed");
      }
    },
  });
  return { form, saveState };
}
