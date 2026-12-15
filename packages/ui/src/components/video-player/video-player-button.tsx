import { TooltipButton } from "@avazal/ui/components/buttons/tooltip-button";
import { Kbd } from "@avazal/ui/components/kbd";
import { useVideoPlayer } from "@avazal/ui/lib/media/video-player-context";
import { MEDIA_BUTTON } from "@avazal/ui/lib/media/video-player-styles";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps, ReactElement, ReactNode } from "react";

export function VideoPlayerButton({
  children,
  className,
  hint,
  label,
  render,
  ...props
}: Omit<ComponentProps<"button">, "aria-label"> & {
  readonly children: ReactNode;
  readonly hint?: string;
  readonly label: string;
  readonly render?: ReactElement;
}) {
  const { container } = useVideoPlayer().meta;
  return (
    <TooltipButton
      className={cn(MEDIA_BUTTON, className)}
      container={container}
      description={hint === undefined ? null : <Kbd>{hint}</Kbd>}
      label={label}
      render={render}
      {...props}
    >
      {children}
    </TooltipButton>
  );
}
