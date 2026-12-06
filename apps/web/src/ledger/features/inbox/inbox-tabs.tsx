import { Tabs } from "@avazal/ui/components/tabs/tabs";
import type { Glyph } from "@/ledger/components/icon/glyph";
import {
  activityGlyph,
  filesGlyph,
  threadGlyph,
} from "@/ledger/components/icon/glyphs/inbox-glyphs";
import { chainsGlyph } from "@/ledger/components/icon/glyphs/nav-glyphs";
import { Icon } from "@/ledger/components/icon/icon";
import { InboxChainChip } from "@/ledger/features/inbox/inbox-chain-chip";
import { InboxLinkChain } from "@/ledger/features/inbox/inbox-link-chain";
import type { InboxTab } from "@/ledger/features/inbox/use-inbox-detail";
import type { InboxDetailView } from "@/ledger/queries/compose-inbox-detail";

const TABS: readonly {
  readonly tab: InboxTab;
  readonly label: string;
  readonly glyph: Glyph;
}[] = [
  { tab: "activity", label: "Activity", glyph: activityGlyph },
  { tab: "thread", label: "Thread", glyph: threadGlyph },
  { tab: "linked", label: "Linked", glyph: chainsGlyph },
  { tab: "files", label: "Files", glyph: filesGlyph },
];

export function InboxTabs({
  view,
  counts,
  tab,
  onTab,
}: {
  readonly view: InboxDetailView;
  readonly counts: Readonly<Record<InboxTab, number | undefined>>;
  readonly tab: InboxTab;
  readonly onTab: (tab: InboxTab) => void;
}) {
  const shown = TABS.filter((entry) => counts[entry.tab] !== 0);
  return (
    <div className="flex h-9 shrink-0 items-center gap-4 pr-3 pl-5 shadow-[inset_0_-0.5px_0_var(--color-border),inset_0_0.5px_0_var(--color-border-subtle)]">
      <Tabs size="md" variant="underline">
        {shown.map((entry) => (
          <Tabs.Tab
            active={entry.tab === tab}
            key={entry.tab}
            onClick={() => onTab(entry.tab)}
          >
            <Icon glyph={entry.glyph} size={14} />
            {entry.label}
            {counts[entry.tab] === undefined ? null : (
              <Tabs.Count>{counts[entry.tab]}</Tabs.Count>
            )}
          </Tabs.Tab>
        ))}
      </Tabs>
      {view.chips.length > 0 && (
        <div className="-mr-1 ml-0.5 h-3.5 w-px shrink-0 bg-line-strong" />
      )}
      {view.chips.map((chip) => (
        <InboxChainChip chip={chip} key={chip.label} view={view} />
      ))}
      <InboxLinkChain view={view} />
    </div>
  );
}
