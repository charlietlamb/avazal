import type { LabelPreview, SmartLabelInput } from "@avazal/schema/mail-ai";
import { useMutation } from "@tanstack/react-query";
import { INLINE_ERRORS } from "@/errors/error-policy";
import type { PreviewResult } from "@/labels/label-settings-state";

export function useLabelPreview(
  preview: (input: SmartLabelInput) => Promise<LabelPreview>,
  initial: PreviewResult | null
) {
  const mutation = useMutation({
    mutationFn: preview,
    meta: INLINE_ERRORS,
  });
  const result: PreviewResult | null =
    mutation.data && mutation.variables
      ? { input: mutation.variables, preview: mutation.data }
      : initial;
  return {
    failed: mutation.isError,
    pending: mutation.isPending,
    result,
    run: (input: SmartLabelInput) => mutation.mutate(input),
  };
}

export type LabelPreviewState = ReturnType<typeof useLabelPreview>;
