import { Kbd } from "@avazal/ui/components/kbd";
import { CommandInput } from "@avazal/ui/components/ui/dialog/command";
import { PALETTE_BAND } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { MenuSearchGlyph } from "@/components/shell/command-menu/command-menu-glyphs";

export function CommandMenuInput({
  label,
  onValueChange,
  placeholder,
  value,
}: {
  readonly label: string;
  readonly onValueChange: (value: string) => void;
  readonly placeholder: string;
  readonly value: string;
}) {
  return (
    <CommandInput
      aria-label={label}
      // Switching pages remounts the input, so it takes focus back itself.
      autoFocus
      className="text-sm placeholder:text-ink-muted"
      icon={<MenuSearchGlyph className="size-4 shrink-0 text-ink-faint" />}
      onValueChange={onValueChange}
      placeholder={placeholder}
      trailing={<Kbd className="text-ink-secondary">esc</Kbd>}
      value={value}
      wrapperClassName={cn("h-11", PALETTE_BAND)}
    />
  );
}
