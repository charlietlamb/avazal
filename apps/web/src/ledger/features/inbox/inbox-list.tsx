import { plural } from "@avazal/ui/lib/text/plural";
import { useQuery } from "@tanstack/react-query";
import { inboxGlyph } from "@/ledger/components/icon/glyphs/nav-glyphs";
import { PaneEmpty } from "@/ledger/components/pane-empty/pane-empty";
import { InboxGroup } from "@/ledger/features/inbox/inbox-group";
import { useInboxList } from "@/ledger/features/inbox/use-inbox-list";
import { inboxCountsOptions } from "@/ledger/queries/inbox-queries";

export function InboxList() {
  const { groups, open } = useInboxList();
  const hidden = useQuery(inboxCountsOptions()).data?.hidden ?? 0;
  if (groups.length === 0) {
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
  return (
    <div className="flex grow basis-0 flex-col gap-0.5 overflow-y-auto overscroll-y-contain px-[calc(var(--panel-inset)-var(--spacing)*3)] pb-2">
      {groups.map((group) => (
        <InboxGroup group={group} key={group.group} open={open} />
      ))}
    </div>
  );
}
