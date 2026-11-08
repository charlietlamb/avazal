import type { ThreadRow } from "@avazal/schema/mail/ai";
import { ChevronIcon } from "@/components/icons/app-icons";
import { TabDot } from "@/components/mail/tabs/tab-dot";
import { TABS } from "@/mail/inbox/tabs";

export const TAB_CHIP =
  "mx-2 flex h-6 items-center gap-1.5 rounded-item bg-chip pr-1.5 pl-2 font-medium text-ink text-xs leading-4 [&_svg]:text-ink-faint";

export function TabChipFace({ row }: { readonly row: ThreadRow }) {
  return (
    <>
      <TabDot tab={row.tab} />
      {TABS[row.tab].label}
      <ChevronIcon />
    </>
  );
}
