import {
  type ComposerFrameVariant,
  ComposerFrameVariantContext,
} from "@avazal/ui/components/composer-frame/composer-frame-variant";
import {
  COMPOSER_CARD,
  COMPOSER_WELL,
} from "@avazal/ui/lib/styles/composer-card-styles";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

const SURFACE: Readonly<Record<ComposerFrameVariant, string>> = {
  card: COMPOSER_CARD,
  well: COMPOSER_WELL,
};

export function ComposerFrameRoot({
  className,
  variant = "card",
  ...props
}: ComponentProps<"section"> & { readonly variant?: ComposerFrameVariant }) {
  return (
    <ComposerFrameVariantContext value={variant}>
      <section
        className={cn(SURFACE[variant], "rounded-window", className)}
        data-variant={variant}
        {...props}
      />
    </ComposerFrameVariantContext>
  );
}
