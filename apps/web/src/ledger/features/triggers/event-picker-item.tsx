import { Combobox } from "@base-ui/react/combobox";
import type { TriggerWhen } from "@/ledger/api/contract/trigger";
import { checkGlyph } from "@/ledger/components/icon/glyphs/trigger-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { MenuSourceIcon } from "@/ledger/components/source-icon/menu-source-icon";

export function EventPickerItem({ event }: { readonly event: TriggerWhen }) {
  return (
    <Combobox.Item
      className="group flex h-8 shrink-0 cursor-default items-center gap-2.5 rounded-sm px-2 text-ink-body text-label/4.5 outline-none data-highlighted:bg-menu-selected data-selected:text-ink"
      value={event}
    >
      <span className="flex size-3.5 shrink-0 items-center justify-center rounded-xs shadow-[inset_0_0_0_1px_var(--color-edge)] group-data-selected:bg-ink group-data-selected:shadow-none">
        <Combobox.ItemIndicator>
          <Icon className="text-background" glyph={checkGlyph} size={10} />
        </Combobox.ItemIndicator>
      </span>
      <MenuSourceIcon kind={event.source} />
      <span className="whitespace-pre">{event.label}</span>
    </Combobox.Item>
  );
}
