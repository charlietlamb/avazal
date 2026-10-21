import type { SchedulingPreferences } from "@avazal/schema/scheduling";
import { useAppForm } from "@avazal/ui/hooks/use-app-form";
import { useQueryClient } from "@tanstack/react-query";
import { putSchedulingPreferences } from "@/settings/scheduling-api";
import { preferencesProblem } from "@/settings/scheduling-form";
import { schedulingPreferencesQuery } from "@/settings/settings-queries";
import { useSaveState } from "@/settings/use-inline-text-form";

export function useSchedulingForm(preferences: SchedulingPreferences) {
  const queryClient = useQueryClient();
  const { saveState, trackSave } = useSaveState();
  const form = useAppForm({
    defaultValues: preferences,
    validators: {
      onChange: ({ value }) => preferencesProblem(value) ?? undefined,
    },
    onSubmit: ({ value, formApi }) =>
      trackSave(async () => {
        const saved = await putSchedulingPreferences(value);
        queryClient.setQueryData(schedulingPreferencesQuery.queryKey, saved);
        formApi.reset(saved);
      }),
  });
  return { form, saveState };
}
