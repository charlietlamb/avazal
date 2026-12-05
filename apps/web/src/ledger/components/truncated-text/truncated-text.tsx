import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function TruncatedText({
  children,
  className,
  ...props
}: Omit<ComponentProps<"span">, "children" | "title"> & {
  readonly children: string;
}) {
  return (
    <span
      className={cn("min-w-0 truncate", className)}
      title={children}
      {...props}
    >
      {children}
    </span>
  );
}
