import { SUGGESTION_EMPTY } from "@avazal/ui/lib/styles/overlays/suggestion-menu-styles";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function SuggestionMenuEmpty({
  className,
  ...props
}: ComponentProps<"p">) {
  return <p className={cn(SUGGESTION_EMPTY, className)} {...props} />;
}
