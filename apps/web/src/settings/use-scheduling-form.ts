import type { SchedulingPreferences } from "@avazal/schema/scheduling";
import { useAppForm } from "@avazal/ui/hooks/use-app-form";
import { useQueryClient } from "@tanstack/react-query";
import { toAppError } from "@/errors/app-error";
import { toastAppError } from "@/errors/show-error-toast";
import { putSchedulingPreferences } from "@/settings/scheduling-api";
import { preferencesProblem } from "@/settings/scheduling-form";
import { schedulingPreferencesQuery } from "@/settings/settings-queries";

export function useSchedulingForm(preferences: SchedulingPreferences) {
  const queryClient = useQueryClient();
  return useAppForm({
    defaultValues: preferences,
    validators: {
      onChange: ({ value }) => preferencesProblem(value) ?? undefined,
    },
    onSubmit: async ({ value, formApi }) => {
      try {
        const saved = await putSchedulingPreferences(value);
        queryClient.setQueryData(schedulingPreferencesQuery.queryKey, saved);
        formApi.reset(saved);
      } catch (error) {
        toastAppError(toAppError(error), () => formApi.handleSubmit());
      }
    },
  });
}
