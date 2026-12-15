import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function RunPromptInput({
  className,
  ...props
}: ComponentProps<"textarea">) {
  return (
    <textarea
      className={cn(
        "field-sizing-content w-full resize-none bg-transparent px-3 pt-2.5 text-ink text-label leading-5 outline-none placeholder:text-ink-subtle",
        className
      )}
      {...props}
    />
  );
}
