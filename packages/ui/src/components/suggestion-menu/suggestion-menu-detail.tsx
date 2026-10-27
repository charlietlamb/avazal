import { MENU_HINT } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function SuggestionMenuDetail({
  className,
  ...props
}: ComponentProps<"span">) {
  return <span className={cn(MENU_HINT, "max-w-1/2", className)} {...props} />;
}
