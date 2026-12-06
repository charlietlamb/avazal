import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import { useQuery } from "@tanstack/react-query";
import { inboxCountsOptions } from "@/ledger/queries/inbox-queries";

export function InboxNavCount() {
  const { data } = useQuery(inboxCountsOptions());
  return data?.needsYou ? (
    <SidebarItem.Slot className="text-ink-subtle" variant="count">
      {data.needsYou}
    </SidebarItem.Slot>
  ) : null;
}
