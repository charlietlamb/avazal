import { MENU_SURFACE } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { Combobox } from "@base-ui/react/combobox";
import type { ComponentProps } from "react";

export function ComboboxPopup({
  className,
  positionerProps,
  ...props
}: ComponentProps<typeof Combobox.Popup> & {
  readonly positionerProps?: ComponentProps<typeof Combobox.Positioner>;
}) {
  return (
    <Combobox.Portal>
      <Combobox.Positioner {...positionerProps}>
        <Combobox.Popup
          className={(state) =>
            cn(
              MENU_SURFACE,
              typeof className === "function" ? className(state) : className
            )
          }
          data-slot="combobox-popup"
          {...props}
        />
      </Combobox.Positioner>
    </Combobox.Portal>
  );
}
