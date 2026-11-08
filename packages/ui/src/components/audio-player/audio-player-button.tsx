import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/overlays/tooltip";
import { iconButtonVariants } from "@avazal/ui/lib/styles/buttons/icon-button-variants";
import { cn } from "@avazal/ui/lib/utils";
import type { VariantProps } from "class-variance-authority";
import type { ComponentProps, ReactElement, ReactNode } from "react";

export function AudioPlayerButton({
  children,
  className,
  label,
  render,
  variant,
  ...props
}: Omit<ComponentProps<"button">, "aria-label"> &
  Pick<VariantProps<typeof iconButtonVariants>, "variant"> & {
    readonly children: ReactNode;
    readonly label: string;
    readonly render?: ReactElement;
  }) {
  return (
    <Tooltip>
      <TooltipTrigger
        aria-label={label}
        className={cn(iconButtonVariants({ size: "sm", variant }), className)}
        render={render ?? <button type="button" />}
        {...props}
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
