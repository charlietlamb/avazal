import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { useMutation } from "@tanstack/react-query";
import { INLINE_ERRORS } from "@/errors/error-policy";
import { deletionProblem } from "@/settings/deletion/deletion-copy";

export function useDeletionForm({
  matches,
  onClose,
  onConfirm,
}: {
  readonly matches: (confirmation: string) => boolean;
  readonly onClose: () => void;
  readonly onConfirm: (confirmation: string) => Promise<unknown>;
}) {
  const mutation = useMutation({
    mutationFn: onConfirm,
    meta: INLINE_ERRORS,
    onSuccess: onClose,
  });
  const form = useAppForm({
    defaultValues: { confirmation: "" },
    onSubmit: ({ value }) => {
      if (!matches(value.confirmation)) {
        return;
      }
      return mutation.mutateAsync(value.confirmation).catch(() => undefined);
    },
  });
  return {
    form,
    failure: mutation.isError ? deletionProblem(mutation.error) : null,
  };
}
