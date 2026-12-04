import { COMPOSER_CARD } from "@avazal/ui/lib/styles/composer-card-styles";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function ComposerFrameRoot({
  className,
  ...props
}: ComponentProps<"section">) {
  return (
    <section
      className={cn(COMPOSER_CARD, "rounded-window", className)}
      {...props}
    />
  );
}
