import type { ThreadRow } from "@avazal/schema/mail/ai";
import { TabDot } from "@/components/mail/tabs/tab-dot";
import { TABS } from "@/mail/inbox/tabs";

export function TabChip({ row }: { readonly row: ThreadRow }) {
  return (
    <span
      className="mx-2 flex h-6 items-center gap-1.5 rounded-item bg-chip px-2 font-medium text-ink text-xs leading-4"
      data-design="tab-chip"
    >
      <TabDot tab={row.tab} />
      {TABS[row.tab].label}
    </span>
  );
}
