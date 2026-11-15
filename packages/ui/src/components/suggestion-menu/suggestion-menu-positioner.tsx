import { SuggestionMenuRoot } from "@avazal/ui/components/suggestion-menu/suggestion-menu-root";
import { cn } from "@avazal/ui/lib/utils";
import { Popover } from "@base-ui/react/popover";
import type { ComponentProps, ReactNode } from "react";

export function SuggestionMenuPositioner({
  align = "start",
  anchor,
  side = "top",
  children,
  className,
}: {
  readonly align?: ComponentProps<typeof Popover.Positioner>["align"];
  readonly anchor: ComponentProps<typeof Popover.Positioner>["anchor"];
  readonly side?: ComponentProps<typeof Popover.Positioner>["side"];
  readonly children: ReactNode;
  readonly className?: string;
}) {
  return (
    <Popover.Root modal={false} open>
      <Popover.Portal>
        <Popover.Positioner
          align={align}
          anchor={anchor}
          className="z-50"
          collisionPadding={8}
          side={side}
          sideOffset={side === "top" ? 6 : 4}
        >
          <Popover.Popup
            finalFocus={false}
            initialFocus={false}
            render={
              <SuggestionMenuRoot
                className={cn(
                  "max-h-[min(25rem,var(--available-height))] max-w-(--available-width)",
                  className
                )}
              />
            }
            role="presentation"
          >
            {children}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
