import { useFieldContext } from "@avazal/ui/hooks/form/form-context";
import type { ComponentProps } from "react";
import { TextInput } from "@/ledger/components/controls/text-input";

export function TextField(
  props: Omit<ComponentProps<typeof TextInput>, "value" | "onChange">
) {
  const field = useFieldContext<string>();
  return (
    <TextInput
      id={field.name}
      onBlur={field.handleBlur}
      onChange={(event) => field.handleChange(event.target.value)}
      value={field.state.value}
      {...props}
    />
  );
}
