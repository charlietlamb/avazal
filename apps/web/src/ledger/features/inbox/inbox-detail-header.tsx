import { useCopy } from "@avazal/ui/hooks/use-copy";
import { IconButton } from "@/ledger/components/controls/icon-button";
import { chevronRightGlyph } from "@/ledger/components/icon/glyphs/common-glyphs";
import { checkGlyph } from "@/ledger/components/icon/glyphs/log-glyphs";
import { chainsGlyph } from "@/ledger/components/icon/glyphs/nav-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { SourceIcon } from "@/ledger/components/source-icon/source-icon";
import { TruncatedText } from "@/ledger/components/truncated-text/truncated-text";
import { InboxDoneButton } from "@/ledger/features/inbox/inbox-done-button";
import { InboxMarkMenu } from "@/ledger/features/inbox/inbox-mark-menu";
import { placeLabel } from "@/ledger/features/inbox/inbox-phrase";
import type { InboxMarking } from "@/ledger/features/inbox/use-inbox-mark";
import type { InboxDetailView } from "@/ledger/queries/compose-inbox-detail";

export function InboxDetailHeader({
  view,
  mark,
  done,
}: {
  readonly view: InboxDetailView;
  readonly mark: ((marking: InboxMarking) => void) | undefined;
  readonly done: (() => void) | undefined;
}) {
  const { copied, copy } = useCopy();
  const { item } = view;
  return (
    <header className="flex h-13 shrink-0 items-center gap-2 pr-3 pl-5">
      <SourceIcon kind={view.placeKind} size={14} />
      <span className="shrink-0 text-ink-muted text-label/4.5">
        {placeLabel(item)}
      </span>
      <Icon className="text-ink-ghost" glyph={chevronRightGlyph} size={12} />
      <TruncatedText className="font-medium text-ink text-label/4.5">
        {item.chain?.title ?? item.title}
      </TruncatedText>
      <div className="grow basis-0" />
      <div className="flex items-center gap-0.5">
        {mark === undefined ? null : <InboxMarkMenu onMark={mark} />}
        <IconButton
          aria-label={copied ? "Copied" : "Copy link"}
          className="text-ink-faint"
          glyph={copied ? checkGlyph : chainsGlyph}
          onClick={() => copy(window.location.href)}
          size={15}
        />
      </div>
      {mark === undefined ? null : (
        <>
          <div className="mr-2.5 ml-2 h-4 w-px shrink-0 bg-border-subtle" />
          <InboxDoneButton onDone={done} />
        </>
      )}
    </header>
  );
}
