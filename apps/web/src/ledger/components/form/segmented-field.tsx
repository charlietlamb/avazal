import { useFieldContext } from "@avazal/ui/hooks/form/form-context";
import type { ComponentProps } from "react";
import { Segmented } from "@/ledger/components/controls/segmented";

export function SegmentedField<T extends string>(
  props: Omit<ComponentProps<typeof Segmented<T>>, "value" | "onValueChange">
) {
  const field = useFieldContext<T>();
  return (
    <Segmented
      onValueChange={field.handleChange}
      value={field.state.value}
      {...props}
    />
  );
}
