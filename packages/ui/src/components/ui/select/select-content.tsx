import { Select as SelectPrimitive } from "@base-ui/react/select"
import { CaretDownIcon, CaretUpIcon } from "@phosphor-icons/react"

import { MENU_SURFACE, POPUP_MOTION } from "@avazal/ui/lib/popup"
import { cn } from "@avazal/ui/lib/utils"

const SCROLL_ARROW =
  "z-10 flex w-full cursor-default items-center justify-center bg-menu py-1 [&_svg:not([class*='size-'])]:size-3.5"

function SelectContent({
  className,
  children,
  side = "bottom",
  sideOffset = 4,
  align = "start",
  alignOffset = 0,
  alignItemWithTrigger = false,
  ...props
}: SelectPrimitive.Popup.Props &
  Pick<
    SelectPrimitive.Positioner.Props,
    "align" | "alignOffset" | "side" | "sideOffset" | "alignItemWithTrigger"
  >) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Positioner
        side={side}
        sideOffset={sideOffset}
        align={align}
        alignOffset={alignOffset}
        alignItemWithTrigger={alignItemWithTrigger}
        className="isolate z-50"
      >
        <SelectPrimitive.Popup
          data-slot="select-content"
          data-align-trigger={alignItemWithTrigger}
          className={cn(
            "no-scrollbar relative isolate z-50 max-h-(--available-height) w-(--anchor-width) min-w-32 overflow-x-hidden overflow-y-auto data-[align-trigger=true]:transition-none",
            MENU_SURFACE,
            POPUP_MOTION,
            className
          )}
          {...props}
        >
          <SelectPrimitive.ScrollUpArrow
            data-slot="select-scroll-up-button"
            className={cn("top-0", SCROLL_ARROW)}
          >
            <CaretUpIcon />
          </SelectPrimitive.ScrollUpArrow>
          <SelectPrimitive.List>{children}</SelectPrimitive.List>
          <SelectPrimitive.ScrollDownArrow
            data-slot="select-scroll-down-button"
            className={cn("bottom-0", SCROLL_ARROW)}
          >
            <CaretDownIcon />
          </SelectPrimitive.ScrollDownArrow>
        </SelectPrimitive.Popup>
      </SelectPrimitive.Positioner>
    </SelectPrimitive.Portal>
  )
}

export { SelectContent }
