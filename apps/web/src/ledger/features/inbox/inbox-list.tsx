import { plural } from "@avazal/ui/lib/text/plural";
import { useQuery } from "@tanstack/react-query";
import { inboxGlyph } from "@/ledger/components/icon/glyphs/nav-glyphs";
import { PaneEmpty } from "@/ledger/components/pane-empty/pane-empty";
import { InboxGroup } from "@/ledger/features/inbox/inbox-group";
import { useInboxList } from "@/ledger/features/inbox/use-inbox-list";
import { inboxCountsOptions } from "@/ledger/queries/inbox-queries";

export function InboxList() {
  const { tiers, open, laterOpen, toggleLater } = useInboxList();
  const hidden = useQuery(inboxCountsOptions()).data?.hidden ?? 0;
  if (tiers.length === 0) {
    return (
      <PaneEmpty glyph={inboxGlyph} title="Nothing needs you">
        {hidden > 0 ? (
          <span className="text-ink-faint text-xs/4">
            {plural(hidden, "quieter ask")} hidden
          </span>
        ) : null}
      </PaneEmpty>
    );
  }
  return tiers.map((group) =>
    group.tier === "later" ? (
      <InboxGroup
        expanded={laterOpen}
        group={group}
        key={group.tier}
        onToggle={toggleLater}
        open={open}
      />
    ) : (
      <InboxGroup group={group} key={group.tier} open={open} />
    )
  );
}
