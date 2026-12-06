import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { placeLabel } from "@/ledger/features/inbox/inbox-phrase";
import type { InboxItem } from "@/ledger/queries/compose-inbox";

export function InboxPlace({ item }: { readonly item: InboxItem }) {
  return (
    <span className="ml-1.5 flex min-w-0 shrink-0 items-center gap-1.5">
      <SourceIcon
        className="text-ink-muted"
        kind={item.place.source}
        size={13}
      />
      <span className="truncate text-ink-faint text-xs/4">
        {placeLabel(item)}
      </span>
    </span>
  );
}
