import { useDesign } from "@avazal/ui/lib/table-toolbar/table-toolbar-context";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function TableToolbarBar({
  className,
  ...props
}: ComponentProps<"div">) {
  return (
    <div
      className={cn("flex h-11 shrink-0 items-center gap-0.5", className)}
      data-design={useDesign("toolbar")}
      {...props}
    />
  );
}
