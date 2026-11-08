import { SUGGESTION_LIST } from "@avazal/ui/lib/styles/overlays/suggestion-menu-styles";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function SuggestionMenuList({
  className,
  ...props
}: ComponentProps<"div">) {
  return (
    <div className={cn(SUGGESTION_LIST, className)} role="listbox" {...props} />
  );
}
