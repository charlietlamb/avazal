import { Button } from "@avazal/ui/components/buttons/button";
import { PlusGlyph } from "@avazal/ui/components/table-toolbar/sheet-icons";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";

export function AddFieldButton({
  className,
  ...props
}: ComponentProps<"button">) {
  return (
    <Button
      className={cn(
        "flex h-7 items-center gap-1.5 rounded-control bg-alpha-4 px-2 text-ink-muted text-label leading-4.5 outline-none hover:bg-alpha-8 hover:text-ink focus-visible:bg-alpha-8 data-popup-open:bg-alpha-8 [&_svg]:size-3",
        className
      )}
      size={null}
      type="button"
      variant={null}
      {...props}
    >
      <PlusGlyph />
      Add field
    </Button>
  );
}
