import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function ToastText({ className, ...props }: ComponentProps<"p">) {
  return (
    <p
      className={cn(
        "flex min-w-0 flex-1 items-center gap-1.5 text-label leading-4",
        className
      )}
      {...props}
    />
  );
}
