import { FLOATING_SURFACE, POPUP_MOTION } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { PreviewCard as PreviewCardPrimitive } from "@base-ui/react/preview-card";
import type { ReactNode } from "react";

export const PreviewCard = PreviewCardPrimitive.Root;

export const PreviewCardTrigger = PreviewCardPrimitive.Trigger;

export function PreviewCardContent({
  align = "start",
  side = "bottom",
  sideOffset = 6,
  className,
  ...props
}: PreviewCardPrimitive.Popup.Props &
  Pick<
    PreviewCardPrimitive.Positioner.Props,
    "align" | "side" | "sideOffset"
  >) {
  return (
    <PreviewCardPrimitive.Portal>
      <PreviewCardPrimitive.Positioner
        align={align}
        className="isolate z-50 outline-none"
        side={side}
        sideOffset={sideOffset}
      >
        <PreviewCardPrimitive.Popup
          className={cn(
            "max-w-(--available-width) outline-none",
            POPUP_MOTION,
            className
          )}
          {...props}
        />
      </PreviewCardPrimitive.Positioner>
    </PreviewCardPrimitive.Portal>
  );
}

const HOVER_PREVIEW_DELAY_MS = 400;

export function HoverPreview({
  trigger,
  children,
  card,
  className,
}: {
  readonly trigger: PreviewCardPrimitive.Trigger.Props["render"];
  readonly children: ReactNode;
  readonly card: ReactNode;
  readonly className?: string;
}) {
  return (
    <PreviewCard>
      <PreviewCardTrigger delay={HOVER_PREVIEW_DELAY_MS} render={trigger}>
        {children}
      </PreviewCardTrigger>
      <PreviewCardContent
        className={cn(FLOATING_SURFACE, "rounded-lg", className)}
      >
        {card}
      </PreviewCardContent>
    </PreviewCard>
  );
}
