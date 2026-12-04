import { cn } from "@avazal/ui/lib/utils";
import { Switch as BaseSwitch } from "@base-ui/react/switch";
import type { ComponentProps } from "react";

export function Switch({
  className,
  ...props
}: ComponentProps<typeof BaseSwitch.Root>) {
  return (
    <BaseSwitch.Root
      className={cn(
        "flex h-4.5 w-7.5 shrink-0 items-center rounded-full bg-chip p-0.5 outline-none transition-colors duration-100 focus-visible:shadow-[0_0_0_2px_var(--color-panel),0_0_0_3px_var(--color-ink)] data-checked:justify-end data-checked:bg-ink",
        className
      )}
      {...props}
    >
      <BaseSwitch.Thumb className="size-3.5 shrink-0 rounded-full bg-panel" />
    </BaseSwitch.Root>
  );
}
