import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function CalendarDateNumber({
  className,
  today,
  ...props
}: ComponentProps<"span"> & { readonly today: boolean }) {
  return (
    <span
      className={cn(
        "flex h-4.5 min-w-4.5 items-center justify-center rounded-full px-1",
        className,
        today && "bg-brand text-primary-foreground"
      )}
      {...props}
    />
  );
}
