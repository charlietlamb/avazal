import { cn } from "@avazal/ui/lib/utils";
import { Combobox } from "@base-ui/react/combobox";
import type { ComponentProps } from "react";

export function ComboboxInput({
  className,
  ...props
}: ComponentProps<typeof Combobox.Input>) {
  return (
    <Combobox.Input
      className={(state) =>
        cn(
          "min-w-0 bg-transparent text-ink outline-none",
          typeof className === "function" ? className(state) : className
        )
      }
      data-slot="combobox-input"
      {...props}
    />
  );
}
