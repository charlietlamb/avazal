import { Input } from "@avazal/ui/components/inputs/input";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function TextInput({
  className,
  ...props
}: Omit<ComponentProps<typeof Input>, "size">) {
  return (
    <Input
      className={cn(
        "w-60 shrink-0 border-0 bg-raised text-ink text-label/4.5 shadow-[0_0_0_0.5px_#FFFFFF24,0_1px_2px_#00000066] placeholder:text-ink-faint focus-within:ring-0 focus:shadow-[0_0_0_1px_var(--color-ink),0_0_0_3px_#FFFFFF14] focus-visible:ring-0",
        className
      )}
      {...props}
    />
  );
}
