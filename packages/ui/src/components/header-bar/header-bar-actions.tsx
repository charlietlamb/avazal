import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function HeaderBarActions({
  className,
  ...props
}: ComponentProps<"div">) {
  return (
    <div className={cn("layout-end flex items-center", className)} {...props} />
  );
}
