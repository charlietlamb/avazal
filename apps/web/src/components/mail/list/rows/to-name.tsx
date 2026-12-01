import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";
import { RowFace } from "@/components/mail/row-face/row-face";

export function ToName({
  children,
  className,
  ...props
}: ComponentProps<typeof RowFace.Name>) {
  return (
    <RowFace.Name className={cn("font-medium", className)} {...props}>
      <span className="text-ink-faint">To </span>
      {children}
    </RowFace.Name>
  );
}
