import { cn } from "@avazal/ui/lib/utils";
import { Combobox } from "@base-ui/react/combobox";
import type { ComponentProps } from "react";

export function ComboboxItem({
  className,
  ...props
}: ComponentProps<typeof Combobox.Item>) {
  return (
    <Combobox.Item
      className={(state) =>
        cn(
          "flex cursor-default px-2 outline-none data-highlighted:bg-menu-selected",
          typeof className === "function" ? className(state) : className
        )
      }
      data-slot="combobox-item"
      {...props}
    />
  );
}
