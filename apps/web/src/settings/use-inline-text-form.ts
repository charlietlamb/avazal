import { useAppForm } from "@avazal/ui/hooks/use-app-form";
import { Schema } from "effect";
import { useState } from "react";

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

function useSaveState() {
  const [saveState, setSaveState] = useState<InlineSaveState>("idle");
  const trackSave = async (save: () => Promise<void>) => {
    setSaveState("idle");
    try {
      await save();
      setSaveState("saved");
    } catch {
      setSaveState("failed");
    }
  };
  return { saveState, trackSave };
}

export function useInlineTextForm({
  onSave,
  value,
}: {
  readonly onSave: (value: string) => Promise<unknown>;
  readonly value: string;
}) {
  const { saveState, trackSave } = useSaveState();
  const form = useAppForm({
    defaultValues: { value },
    onSubmit: ({ value: submitted, formApi }) =>
      trackSave(async () => {
        const trimmed = submitted.value.trim();
        await onSave(trimmed);
        formApi.reset({ value: trimmed });
      }),
  });
  return { form, saveState };
}

export type InlineTextForm = ReturnType<typeof useInlineTextForm>["form"];
