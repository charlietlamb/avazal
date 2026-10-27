import { SUGGESTION_FOOTER } from "@avazal/ui/lib/suggestion-menu-styles";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function SuggestionMenuFooter({
  className,
  ...props
}: ComponentProps<"div">) {
  return (
    <div aria-hidden className={cn(SUGGESTION_FOOTER, className)} {...props} />
  );
}
