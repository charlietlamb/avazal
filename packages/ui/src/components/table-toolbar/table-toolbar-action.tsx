import { Button } from "@avazal/ui/components/buttons/button";
import { Kbd } from "@avazal/ui/components/kbd";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/overlays/tooltip";
import { PlusGlyph } from "@avazal/ui/components/table-toolbar/sheet-icons";
import { useShortcutClick } from "@avazal/ui/hooks/keyboard/use-shortcut-click";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function TableToolbarAction({
  children,
  className,
  shortcut = "n",
  variant = "tint",
  ...props
}: Omit<ComponentProps<typeof Button>, "ref" | "size" | "variant"> & {
  readonly shortcut?: string;
  readonly variant?: "brand" | "tint";
}) {
  const ref = useShortcutClick<HTMLButtonElement>(shortcut, {});
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            aria-keyshortcuts={shortcut.toUpperCase()}
            className={cn("ml-2.5 pr-2.5", className)}
            ref={ref}
            size="toolbar"
            variant={variant}
            {...props}
          />
        }
      >
        <PlusGlyph />
        {children}
        {variant === "brand" ? (
          <Kbd aria-hidden variant="brand-tile">
            {shortcut.toUpperCase()}
          </Kbd>
        ) : null}
      </TooltipTrigger>
      <TooltipContent side="bottom">
        {children}
        <Kbd>{shortcut.toUpperCase()}</Kbd>
      </TooltipContent>
    </Tooltip>
  );
}
