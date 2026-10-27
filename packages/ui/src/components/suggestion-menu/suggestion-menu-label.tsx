import { MENU_LABEL } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function SuggestionMenuLabel({
  className,
  ...props
}: ComponentProps<"div">) {
  return (
    <div
      className={cn("shrink-0", MENU_LABEL, className)}
      role="presentation"
      {...props}
    />
  );
}
