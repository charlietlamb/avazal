import { CommandPaletteEnterKey } from "@avazal/ui/components/command-palette/command-palette-enter-key";
import { CommandItem } from "@avazal/ui/components/ui/dialog/command";
import { PALETTE_ITEM } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function CommandPaletteRow({
  children,
  className,
  ...props
}: ComponentProps<typeof CommandItem>) {
  return (
    <CommandItem className={cn(PALETTE_ITEM, className)} {...props}>
      {children}
      <CommandPaletteEnterKey />
    </CommandItem>
  );
}
