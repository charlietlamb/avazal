import { SuggestionMenuRoot } from "@avazal/ui/components/suggestion-menu/suggestion-menu-root";
import { cn } from "@avazal/ui/lib/utils";
import { Popover } from "@base-ui/react/popover";
import type { ComponentProps, ReactNode } from "react";

export function SuggestionMenuPositioner({
  anchor,
  children,
  className,
}: {
  readonly anchor: ComponentProps<typeof Popover.Positioner>["anchor"];
  readonly children: ReactNode;
  readonly className?: string;
}) {
  return (
    <Popover.Root modal={false} open>
      <Popover.Portal>
        <Popover.Positioner
          align="start"
          anchor={anchor}
          className="z-50"
          collisionPadding={8}
          side="top"
          sideOffset={6}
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
