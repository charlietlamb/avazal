import { MENU_SURFACE } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function SuggestionMenuRoot({
  className,
  ...props
}: ComponentProps<"div">) {
  return (
    <div
      className={cn("flex max-h-100 flex-col", MENU_SURFACE, className)}
      {...props}
    />
  );
}
