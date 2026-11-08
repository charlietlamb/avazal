import { Radio as RadioPrimitive } from "@base-ui/react/radio";
import { RadioGroup as RadioGroupPrimitive } from "@base-ui/react/radio-group";
import { cn } from "../../lib/utils";
import { CHOICE_CONTROL } from "./checkbox";

export const RadioGroup = RadioGroupPrimitive;

export function Radio({ className, ...props }: RadioPrimitive.Root.Props) {
  return (
    <RadioPrimitive.Root
      className={cn(CHOICE_CONTROL, "rounded-full", className)}
      {...props}
    >
      <RadioPrimitive.Indicator className="size-1.5 rounded-full bg-panel" />
    </RadioPrimitive.Root>
  );
}
