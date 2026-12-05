import { useFieldContext } from "@avazal/ui/hooks/form/form-context";
import type { ComponentProps } from "react";
import { Switch } from "@/ledger/components/controls/switch";

export function SwitchField(
  props: Omit<ComponentProps<typeof Switch>, "checked" | "onCheckedChange">
) {
  const field = useFieldContext<boolean>();
  return (
    <Switch
      checked={field.state.value}
      id={field.name}
      onCheckedChange={field.handleChange}
      {...props}
    />
  );
}
