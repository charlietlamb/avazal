import { SUGGESTION_LEAD } from "@avazal/ui/lib/styles/overlays/suggestion-menu-styles";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function SuggestionMenuLead({
  className,
  ...props
}: ComponentProps<"span">) {
  return <span className={cn(SUGGESTION_LEAD, className)} {...props} />;
}
