import { Switch as SwitchPrimitive } from "@base-ui/react/switch";
import { cn } from "../lib/utils";

export function Switch({ className, ...props }: SwitchPrimitive.Root.Props) {
  return (
    <SwitchPrimitive.Root
      className={cn(
        "relative inline-flex h-[18px] w-8 shrink-0 cursor-pointer items-center rounded-full bg-ink-ghost p-0.5 outline-none transition-colors duration-150 ease-out focus-visible:ring-4 focus-visible:ring-ring/20 data-disabled:cursor-default data-checked:bg-primary data-disabled:opacity-50",
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb className="size-3.5 rounded-full bg-white shadow-[0_1px_2px_rgb(15_23_42/0.2)] transition-transform duration-150 ease-out data-checked:translate-x-3.5" />
    </SwitchPrimitive.Root>
  );
}
