import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";
import type { Glyph } from "@/components/icon/glyph";
import { Icon } from "@/components/icon/icon";

export function IconButton({
  glyph,
  size = 16,
  className,
  type = "button",
  ...props
}: Omit<ComponentProps<"button">, "children"> & {
  readonly glyph: Glyph;
  readonly size?: number;
}) {
  return (
    <button
      className={cn(
        "flex size-7 shrink-0 cursor-default items-center justify-center rounded-[7px] text-icon outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4",
        className
      )}
      type={type}
      {...props}
    >
      <Icon glyph={glyph} size={size} />
    </button>
  );
}
