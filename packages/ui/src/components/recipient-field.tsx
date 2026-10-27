import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function RecipientField({
  children,
  className,
  ...props
}: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex min-h-9 flex-wrap items-center gap-1.5 rounded-control bg-alpha-4 px-2.5 py-1.5 ring-1 ring-line-strong ring-inset focus-within:ring-edge",
        className
      )}
      {...props}
    >
      <span className="w-5 shrink-0 text-ink-subtle text-label">To</span>
      {children}
    </div>
  );
}
