import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox";
import { CheckIcon } from "@phosphor-icons/react";
import { SURFACE_CONTROL } from "../../lib/theme/surface";
import { cn } from "../../lib/utils";

export const CHOICE_CONTROL = cn(
  "relative inline-flex size-3.5 shrink-0 cursor-pointer items-center justify-center outline-none transition-colors duration-150 ease-out focus-visible:ring-4 focus-visible:ring-ring/20 data-disabled:cursor-default data-disabled:opacity-50",
  SURFACE_CONTROL,
  "data-checked:bg-ink data-checked:shadow-none"
);

export function Checkbox({
  className,
  ...props
}: CheckboxPrimitive.Root.Props) {
  return (
    <CheckboxPrimitive.Root
      className={cn(CHOICE_CONTROL, "rounded-tile", className)}
      {...props}
    >
      <CheckboxPrimitive.Indicator className="flex text-panel">
        <CheckIcon className="size-2.5" weight="bold" />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}
