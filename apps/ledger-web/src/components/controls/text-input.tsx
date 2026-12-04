import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function TextInput({ className, ...props }: ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "h-8 w-60 shrink-0 rounded-md bg-raised px-3 text-ink text-label/4.5 shadow-[0_0_0_0.5px_#FFFFFF24,0_1px_2px_#00000066] outline-none placeholder:text-ink-faint focus:shadow-[0_0_0_1px_var(--color-ink),0_0_0_3px_#FFFFFF14]",
        className
      )}
      {...props}
    />
  );
}
