import { iconButtonVariants } from "@avazal/ui/lib/icon-button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { Button as ButtonPrimitive } from "@base-ui/react/button";
import type { VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";

export function IconButton({
  className,
  size,
  variant,
  ...props
}: ComponentProps<typeof ButtonPrimitive> &
  VariantProps<typeof iconButtonVariants> & { readonly "aria-label": string }) {
  return (
    <ButtonPrimitive
      className={cn(iconButtonVariants({ size, variant }), className)}
      {...props}
    />
  );
}
