import type { Glyph } from "@/components/icon/glyph";
import { Icon } from "@/components/icon/icon";

export function IconTile({ glyph }: { readonly glyph: Glyph }) {
  return (
    <div className="flex size-5 shrink-0 items-center justify-center rounded-sm text-icon shadow-[inset_0_0_0_1px_var(--color-line-strong)]">
      <Icon glyph={glyph} size={12} />
    </div>
  );
}
