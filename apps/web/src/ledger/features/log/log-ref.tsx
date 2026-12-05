import type { EventView } from "@/ledger/api/contract/event";
import { refLinkGlyph } from "@/ledger/components/icon/glyphs/log-glyphs";
import { Icon } from "@/ledger/components/icon/icon";

export function LogRef({ event }: { readonly event: EventView }) {
  const ref = event.refs[0];
  return (
    <div className="flex w-37.5 shrink-0 items-center justify-end gap-1.5 max-sm:h-4.5 max-sm:w-auto max-sm:pl-2">
      {ref ? (
        <>
          <Icon className="text-icon" glyph={refLinkGlyph} size={12} />
          <div className="font-medium text-ink-muted text-xs/4">
            {ref.to.split(":").at(-1)}
          </div>
        </>
      ) : null}
    </div>
  );
}
