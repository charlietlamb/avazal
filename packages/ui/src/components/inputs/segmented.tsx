import { cn } from "@avazal/ui/lib/utils";
import { RadioGroup } from "@base-ui/react/radio-group";

export function Segmented<Value>({
  className,
  ...props
}: RadioGroup.Props<Value>) {
  return (
    <RadioGroup
      className={cn("flex rounded-control bg-alpha-4 p-0.5", className)}
      data-slot="segmented"
      {...props}
    />
  );
}
