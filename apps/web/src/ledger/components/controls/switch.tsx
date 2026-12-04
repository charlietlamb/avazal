import { Switch as UiSwitch } from "@avazal/ui/components/inputs/switch";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function Switch({
  className,
  ...props
}: Omit<ComponentProps<typeof UiSwitch>, "size" | "thumbClassName">) {
  return (
    <UiSwitch
      className={cn(
        "cursor-default bg-chip duration-control focus-visible:shadow-[0_0_0_2px_var(--color-panel),0_0_0_3px_var(--color-ink)] focus-visible:ring-0",
        className
      )}
      size="compact"
      thumbClassName="bg-panel"
      {...props}
    />
  );
}
