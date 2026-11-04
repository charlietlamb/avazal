import { Kbd } from "@avazal/ui/components/kbd";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/tooltip";
import { cn } from "@avazal/ui/lib/utils";
import { useVideoPlayer } from "@avazal/ui/lib/video-player-context";
import { MEDIA_BUTTON } from "@avazal/ui/lib/video-player-styles";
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
    <Tooltip>
      <TooltipTrigger
        aria-label={label}
        className={cn(MEDIA_BUTTON, className)}
        render={render ?? <button type="button" />}
        {...props}
      >
        {children}
      </TooltipTrigger>
      <TooltipContent container={container}>
        {label}
        {hint === undefined ? null : <Kbd>{hint}</Kbd>}
      </TooltipContent>
    </Tooltip>
  );
}
