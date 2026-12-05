import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";
import type { Glyph } from "@/ledger/components/icon/glyph";

export function Icon({
  glyph,
  size = 16,
  className,
  ...props
}: Omit<ComponentProps<"svg">, "children"> & {
  readonly glyph: Glyph;
  readonly size?: number;
}) {
  return (
    <svg
      aria-hidden="true"
      className={cn("inline-block shrink-0", className)}
      fill="none"
      height={size}
      stroke="currentColor"
      viewBox={glyph.viewBox ?? "0 0 16 16"}
      width={size}
      {...props}
    >
      {glyph.body}
    </svg>
  );
}
