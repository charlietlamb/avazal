import { SearchField } from "@avazal/ui/components/search-field/search-field";
import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";
import { searchGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";

export const SEARCH_BOX =
  "flex h-7 shrink-0 items-center gap-2 rounded-compact bg-alpha-4 px-2.5 shadow-[inset_0_0_0_0.5px_var(--color-border)] focus-within:shadow-[inset_0_0_0_1px_var(--color-edge)]";

export const SEARCH_INPUT =
  "min-w-0 grow bg-transparent text-ink text-label/4.5 outline-none placeholder:text-ink-faint";

export function SearchBox({
  className,
  look = "field",
  onValue,
  ...props
}: Omit<ComponentProps<typeof SearchField.Input>, "type"> & {
  readonly look?: "field" | "menu";
}) {
  return (
    <SearchField
      className={cn(
        "w-auto rounded-none bg-transparent ring-0 focus-within:ring-0 has-[kbd]:pr-0",
        look === "menu" ? "h-8.5 px-2" : SEARCH_BOX,
        className
      )}
    >
      <SearchField.Icon render={<Icon glyph={searchGlyph} size={13} />} />
      <SearchField.Input
        className={cn("flex-auto", SEARCH_INPUT)}
        onValue={onValue}
        type={look === "menu" ? "text" : "search"}
        {...props}
      />
    </SearchField>
  );
}
