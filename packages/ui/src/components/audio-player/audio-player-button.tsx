import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/tooltip";
import { iconButtonVariants } from "@avazal/ui/lib/icon-button-variants";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps, ReactElement, ReactNode } from "react";

export function AudioPlayerButton({
  children,
  className,
  label,
  render,
  ...props
}: Omit<ComponentProps<"button">, "aria-label"> & {
  readonly children: ReactNode;
  readonly label: string;
  readonly render?: ReactElement;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        aria-label={label}
        className={cn(iconButtonVariants({ size: "sm" }), className)}
        render={render ?? <button type="button" />}
        {...props}
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
