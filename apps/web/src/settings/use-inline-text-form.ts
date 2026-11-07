import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { useMutation } from "@tanstack/react-query";
import { Schema } from "effect";
import { INLINE_ERRORS } from "@/errors/error-policy";

export type InlineSaveState = "idle" | "saved" | "failed";

export interface InlineNote {
  readonly problem: boolean;
  readonly text: string | null;
}

export const inlineNote = ({
  dirty,
  invalid,
  saveState,
}: {
  readonly dirty: boolean;
  readonly invalid: string | undefined;
  readonly saveState: InlineSaveState;
}): InlineNote => {
  if (invalid !== undefined) {
    return { problem: true, text: invalid };
  }
  if (saveState === "failed") {
    return { problem: true, text: "Couldn't save. Try again." };
  }
  return {
    problem: false,
    text: saveState === "saved" && !dirty ? "Saved" : null,
  };
};

export const requiredText = Schema.standardSchemaV1(
  Schema.Trim.pipe(Schema.nonEmptyString({ message: () => "Can't be empty" }))
);

const saveStateOf = (save: {
  readonly isError: boolean;
  readonly isSuccess: boolean;
}): InlineSaveState => {
  if (save.isError) {
    return "failed";
  }
  return save.isSuccess ? "saved" : "idle";
};

export function useInlineTextForm({
  onSave,
  value,
}: {
  readonly onSave: (value: string) => Promise<unknown>;
  readonly value: string;
}) {
  const save = useMutation({ mutationFn: onSave, meta: INLINE_ERRORS });
  const form = useAppForm({
    defaultValues: { value },
    onSubmit: ({ value: submitted, formApi }) => {
      const trimmed = submitted.value.trim();
      return save
        .mutateAsync(trimmed)
        .then(() => formApi.reset({ value: trimmed }))
        .catch(() => undefined);
    },
  });
  return { form, saveState: saveStateOf(save) };
}

export type InlineTextForm = ReturnType<typeof useInlineTextForm>["form"];
