import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

const SIZE = {
  sm: "h-5 px-1.5",
  md: "h-5.5 gap-1.25 px-1.75",
} as const;

export function Tag({
  size = "sm",
  className,
  ...props
}: ComponentProps<"span"> & { readonly size?: keyof typeof SIZE }) {
  return (
    <span
      className={cn(
        "flex shrink-0 items-center whitespace-pre rounded-sm bg-alpha-4 font-medium text-ink-body text-xs/4 shadow-[inset_0_0_0_1px_var(--color-border)]",
        SIZE[size],
        className
      )}
      {...props}
    />
  );
}
