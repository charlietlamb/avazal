import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

const ALIGN = {
  start: "",
  end: "justify-end text-right",
} as const;

export function ListLane({
  align = "start",
  className,
  ...props
}: ComponentProps<"span"> & { readonly align?: keyof typeof ALIGN }) {
  return (
    <span
      className={cn(
        "flex min-w-0 shrink-0 items-center gap-1.5",
        ALIGN[align],
        className
      )}
      {...props}
    />
  );
}
