import type {
  LabelColor,
  SmartLabel,
  SmartLabelInput,
} from "@avazal/schema/mail/ai";
import { useAppForm } from "@avazal/ui/hooks/form/use-app-form";
import { Option } from "effect";
import { labelFormValues, toLabelInput } from "@/labels/label-form";

export function useLabelForm({
  label,
  defaultColor,
  onSave,
}: {
  readonly label: SmartLabel | null;
  readonly defaultColor: LabelColor;
  readonly onSave: (input: SmartLabelInput) => Promise<void>;
}) {
  return useAppForm({
    defaultValues: labelFormValues(label, defaultColor),
    onSubmit: ({ value }) =>
      Option.match(toLabelInput(value), {
        onNone: () => Promise.resolve(),
        onSome: onSave,
      }),
  });
}

export type LabelForm = ReturnType<typeof useLabelForm>;
