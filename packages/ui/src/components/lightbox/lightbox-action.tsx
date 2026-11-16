import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/overlays/tooltip";
import { MEDIA_BUTTON } from "@avazal/ui/lib/media/video-player-styles";
import type { ComponentProps, ReactElement, ReactNode } from "react";

export function LightboxAction({
  children,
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
        className={MEDIA_BUTTON}
        render={render ?? <button type="button" />}
        {...props}
      >
        {children}
      </TooltipTrigger>
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  );
}
