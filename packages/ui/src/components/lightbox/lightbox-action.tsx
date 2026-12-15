import { TooltipButton } from "@avazal/ui/components/buttons/tooltip-button";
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
    <TooltipButton
      className={MEDIA_BUTTON}
      label={label}
      render={render}
      side="bottom"
      {...props}
    >
      {children}
    </TooltipButton>
  );
}
