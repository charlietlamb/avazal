import { cn } from "@avazal/ui/lib/utils";
import { RAISED_SURFACE } from "@/components/controls/raised-surface";
import type { Glyph } from "@/components/icon/glyph";
import { Icon } from "@/components/icon/icon";

export function AuthBadge({
  glyph,
  size,
}: {
  readonly glyph: Glyph;
  readonly size: number;
}) {
  return (
    <div
      className={cn(
        "flex size-10 shrink-0 items-center justify-center rounded-lg text-ink",
        RAISED_SURFACE
      )}
    >
      <Icon glyph={glyph} size={size} />
    </div>
  );
}
