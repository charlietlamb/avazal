import {
  doneGlyph,
  targetGlyph,
} from "@/ledger/components/icon/glyphs/inbox-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { InboxOpen } from "@/ledger/features/inbox/inbox-open";
import { exitLine } from "@/ledger/features/inbox/inbox-phrase";
import type { InboxDetailView } from "@/ledger/queries/compose-inbox-detail";

export function InboxFooter({ view }: { readonly view: InboxDetailView }) {
  const { openUrl, reason, stage } = view.item;
  const approval = reason === "approval";
  return (
    <footer className="flex h-14 shrink-0 items-center gap-2 pr-3 pl-5 shadow-[inset_0_0.5px_0_var(--color-border-subtle)]">
      {approval ? null : (
        <Icon
          className="text-icon"
          glyph={stage === "done" ? doneGlyph : targetGlyph}
          size={14}
        />
      )}
      <p className="min-w-0 grow basis-0 truncate text-ink-faint text-label/4.5">
        {approval ? null : exitLine(view)}
      </p>
      {openUrl === undefined ? null : (
        <InboxOpen
          href={openUrl}
          kind={approval ? "workspace" : view.placeKind}
        />
      )}
    </footer>
  );
}
