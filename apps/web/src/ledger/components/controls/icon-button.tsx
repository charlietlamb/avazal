import { IconButton as UiIconButton } from "@avazal/ui/components/buttons/icon-button";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";
import type { Glyph } from "@/ledger/components/icon/glyph";
import { Icon } from "@/ledger/components/icon/icon";

export function IconButton({
  glyph,
  size = 16,
  className,
  ...props
}: Omit<ComponentProps<typeof UiIconButton>, "children" | "size"> & {
  readonly glyph: Glyph;
  readonly size?: number;
}) {
  return (
    <UiIconButton
      className={cn(
        "size-7 cursor-default rounded-compact focus-visible:bg-alpha-4 focus-visible:ring-0",
        className
      )}
      size="md"
      {...props}
    >
      <Icon glyph={glyph} size={size} />
    </UiIconButton>
  );
}
