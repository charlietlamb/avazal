import { Input } from "@avazal/ui/components/inputs/input";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";
import { RAISED_SURFACE } from "@/ledger/components/controls/raised-surface";

export function TextInput({
  className,
  ...props
}: Omit<ComponentProps<typeof Input>, "size">) {
  return (
    <Input
      className={cn(
        "w-60 shrink-0 border-0 text-ink text-label/4.5 placeholder:text-ink-faint focus-within:ring-0 focus:shadow-[0_0_0_1px_var(--color-ink),0_0_0_3px_#FFFFFF14] focus-visible:ring-0",
        RAISED_SURFACE,
        className
      )}
      {...props}
    />
  );
}
