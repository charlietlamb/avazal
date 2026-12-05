import { Kbd } from "@avazal/ui/components/kbd";
import { CommandShortcut } from "@avazal/ui/components/ui/dialog/command";

export function CommandPaletteEnterKey() {
  return (
    <CommandShortcut className="ml-0 hidden group-data-[selected=true]/command-item:flex">
      <Kbd className="text-ink-secondary">↵</Kbd>
    </CommandShortcut>
  );
}
