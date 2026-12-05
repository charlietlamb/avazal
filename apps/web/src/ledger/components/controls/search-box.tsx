import { Input } from "@avazal/ui/components/inputs/input";
import { cn } from "@avazal/ui/lib/utils";
import { type ComponentProps, useId } from "react";
import { searchGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { Icon } from "@/ledger/components/icon/icon";

export function SearchBox({
  className,
  id,
  ...props
}: Omit<ComponentProps<"input">, "type">) {
  const fallbackId = useId();
  const inputId = id ?? fallbackId;
  return (
    <label
      className={cn(
        "flex h-7 shrink-0 items-center gap-2 rounded-[7px] bg-alpha-4 px-2.5 shadow-[inset_0_0_0_0.5px_var(--color-border)] focus-within:shadow-[inset_0_0_0_1px_var(--color-edge)]",
        className
      )}
      htmlFor={inputId}
    >
      <Icon className="text-icon" glyph={searchGlyph} size={13} />
      <Input
        className="text-label/4.5 placeholder:text-ink-faint"
        id={inputId}
        type="search"
        variant="inline"
        {...props}
      />
    </label>
  );
}
