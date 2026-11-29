import { Button } from "@avazal/ui/components/buttons/button";
import { KbdChord } from "@avazal/ui/components/kbd";
import { useShortcutClick } from "@avazal/ui/hooks/keyboard/use-shortcut-click";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function TableToolbarAction({
  children,
  className,
  shortcut = "n",
  ...props
}: Omit<ComponentProps<typeof Button>, "ref" | "size" | "variant"> & {
  readonly shortcut?: string;
}) {
  const ref = useShortcutClick<HTMLButtonElement>(shortcut, {});
  return (
    <>
      <span aria-hidden className="mx-1.5 h-4 w-px shrink-0 bg-border" />
      <Button
        aria-keyshortcuts={shortcut.toUpperCase()}
        className={cn("gap-2 pr-1.5 pl-2.5 shadow-action", className)}
        ref={ref}
        size="mail"
        variant="brand"
        {...props}
      >
        {children}
        <KbdChord aria-hidden keys={shortcut} variant="brand-tile" />
      </Button>
    </>
  );
}
