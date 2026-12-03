import { CHANGE_REQUEST_MIN_LENGTH } from "@avazal/schema/change-requests";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import type { useStartChangeRequest } from "@/change-requests/use-start-change-request";

export const promptReady = (prompt: string) =>
  prompt.trim().length >= CHANGE_REQUEST_MIN_LENGTH;

export const useChangeRequestForm = (
  start: ReturnType<typeof useStartChangeRequest>,
  onSent: () => void
) =>
  useAppForm({
    defaultValues: { prompt: "" },
    onSubmit: ({ value, formApi }) => {
      if (promptReady(value.prompt) && !start.isPending) {
        start.mutate(value.prompt.trim(), {
          onSuccess: () => {
            onSent();
            formApi.reset();
          },
        });
      }
    },
  });

export type ChangeRequestFormApi = ReturnType<typeof useChangeRequestForm>;
