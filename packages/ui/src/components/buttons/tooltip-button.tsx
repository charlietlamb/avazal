import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/overlays/tooltip";
import type { ComponentProps, ReactNode } from "react";

export function TooltipButton({
  children,
  container,
  description,
  label,
  render,
  side,
  ...props
}: Omit<ComponentProps<"button">, "aria-label"> &
  Pick<ComponentProps<typeof TooltipTrigger>, "render"> &
  Pick<ComponentProps<typeof TooltipContent>, "container" | "side"> & {
    readonly description?: ReactNode;
    readonly label: string;
  }) {
  return (
    <Tooltip>
      <TooltipTrigger
        aria-label={label}
        render={render ?? <button type="button" />}
        {...props}
      >
        {children}
      </TooltipTrigger>
      <TooltipContent container={container} side={side}>
        {label}
        {description}
      </TooltipContent>
    </Tooltip>
  );
}
