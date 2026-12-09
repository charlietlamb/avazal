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
        "w-60 shrink-0 text-ink text-label/4.5 placeholder:text-ink-faint",
        RAISED_SURFACE,
        className
      )}
      {...props}
    />
  );
}
