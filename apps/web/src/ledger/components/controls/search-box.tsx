import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";
import { searchGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";

export const SEARCH_BOX =
  "flex h-7 shrink-0 items-center gap-2 rounded-[7px] bg-alpha-4 px-2.5 shadow-[inset_0_0_0_0.5px_var(--color-border)] focus-within:shadow-[inset_0_0_0_1px_var(--color-edge)]";

export const SEARCH_INPUT =
  "min-w-0 grow bg-transparent text-ink text-label/4.5 outline-none placeholder:text-ink-faint";

export function SearchBox({
  className,
  ...props
}: Omit<ComponentProps<"input">, "type">) {
  return (
    <label className={cn(SEARCH_BOX, className)}>
      <Icon className="text-icon" glyph={searchGlyph} size={13} />
      <input className={SEARCH_INPUT} type="search" {...props} />
    </label>
  );
}
