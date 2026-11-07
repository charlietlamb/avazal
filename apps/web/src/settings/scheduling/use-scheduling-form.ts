import type { SchedulingPreferences } from "@avazal/schema/calendar/scheduling";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toAppError } from "@/errors/app-error";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { toastAppError } from "@/errors/show-error-toast";
import { putSchedulingPreferences } from "@/settings/api/scheduling-api";
import { schedulingPreferencesQuery } from "@/settings/api/settings-queries";
import { preferencesProblem } from "@/settings/scheduling/scheduling-form";

export function useSchedulingForm(preferences: SchedulingPreferences) {
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: putSchedulingPreferences,
    meta: INLINE_ERRORS,
    onSuccess: (saved) =>
      queryClient.setQueryData(schedulingPreferencesQuery.queryKey, saved),
  });
  return useAppForm({
    defaultValues: preferences,
    validators: {
      onChange: ({ value }) => preferencesProblem(value) ?? undefined,
    },
    onSubmit: ({ value, formApi }) =>
      save
        .mutateAsync(value)
        .then((saved) => formApi.reset(saved))
        .catch((error: unknown) =>
          toastAppError(toAppError(error), () => formApi.handleSubmit())
        ),
  });
}
export type SchedulingForm = ReturnType<typeof useSchedulingForm>;
