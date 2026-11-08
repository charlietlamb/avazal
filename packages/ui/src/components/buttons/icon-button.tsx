import {
  ICON_BUTTON_LOOKS,
  type IconButtonLook,
} from "@avazal/ui/lib/styles/buttons/icon-button-looks";
import { iconButtonVariants } from "@avazal/ui/lib/styles/buttons/icon-button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { Button as ButtonPrimitive } from "@base-ui/react/button";
import type { VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";

export function IconButton({
  className,
  look,
  size,
  variant,
  ...props
}: ComponentProps<typeof ButtonPrimitive> &
  VariantProps<typeof iconButtonVariants> & {
    readonly "aria-label": string;
    readonly look?: IconButtonLook;
  }) {
  return (
    <ButtonPrimitive
      className={cn(
        look === undefined
          ? iconButtonVariants({ size, variant })
          : ICON_BUTTON_LOOKS[look],
        className
      )}
      {...props}
    />
  );
}
