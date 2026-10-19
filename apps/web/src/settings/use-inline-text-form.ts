import { useAppForm } from "@avazal/ui/hooks/use-app-form";
import { Schema } from "effect";
import { useState } from "react";

export type InlineSaveState = "idle" | "saved" | "failed";

export const requiredText = Schema.standardSchemaV1(
  Schema.Trim.pipe(Schema.nonEmptyString({ message: () => "Can't be empty" }))
);

export function useInlineTextForm({
  onSave,
  value,
}: {
  readonly onSave: (value: string) => Promise<unknown>;
  readonly value: string;
}) {
  const [saveState, setSaveState] = useState<InlineSaveState>("idle");
  const form = useAppForm({
    defaultValues: { value },
    onSubmit: async ({ value: submitted, formApi }) => {
      setSaveState("idle");
      const trimmed = submitted.value.trim();
      try {
        await onSave(trimmed);
        formApi.reset({ value: trimmed });
        setSaveState("saved");
      } catch {
        setSaveState("failed");
      }
    },
  });
  return { form, saveState };
}
