import { inboxGlyph } from "@/ledger/components/icon/glyphs/nav-glyphs";
import { PaneEmpty } from "@/ledger/components/pane-empty/pane-empty";
import { InboxGroup } from "@/ledger/features/inbox/inbox-group";
import { useInboxList } from "@/ledger/features/inbox/use-inbox-list";

export function InboxList() {
  const { groups, open } = useInboxList();
  if (groups.length === 0) {
    return <PaneEmpty glyph={inboxGlyph} title="Nothing needs you" />;
  }
  return (
    <div className="flex grow basis-0 flex-col gap-0.5 overflow-y-auto overscroll-y-contain px-2 pb-2">
      {groups.map((group) => (
        <InboxGroup group={group} key={group.group} open={open} />
      ))}
    </div>
  );
}
