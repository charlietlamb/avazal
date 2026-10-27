import { MENU_SEPARATOR } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function SuggestionMenuSeparator({
  className,
  ...props
}: ComponentProps<"div">) {
  return (
    <div
      aria-hidden
      className={cn("shrink-0", MENU_SEPARATOR, className)}
      {...props}
    />
  );
}
