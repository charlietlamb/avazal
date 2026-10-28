import { POPOVER_SURFACE, POPUP_MOTION } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { Popover as PopoverPrimitive } from "@base-ui/react/popover";

export const Popover = PopoverPrimitive.Root;

export const PopoverTrigger = PopoverPrimitive.Trigger;

export function PopoverContent({
  align = "end",
  side,
  sideOffset = 6,
  className,
  ...props
}: PopoverPrimitive.Popup.Props &
  Pick<PopoverPrimitive.Positioner.Props, "align" | "side" | "sideOffset">) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Positioner
        align={align}
        className="isolate z-50 outline-none"
        side={side}
        sideOffset={sideOffset}
      >
        <PopoverPrimitive.Popup
          className={cn(
            "max-h-(--available-height) max-w-(--available-width) overflow-y-auto",
            POPOVER_SURFACE,
            POPUP_MOTION,
            className
          )}
          {...props}
        />
      </PopoverPrimitive.Positioner>
    </PopoverPrimitive.Portal>
  );
}
