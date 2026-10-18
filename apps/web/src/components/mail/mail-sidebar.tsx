import { Sidebar } from "@avazal/ui/components/ui/sidebar";
import { SidebarMenu } from "@avazal/ui/components/ui/sidebar-menu";
import { useSuspenseQuery } from "@tanstack/react-query";
import { SidebarBrand } from "@/components/mail/sidebar-brand";
import {
  MAILBOX_ITEMS,
  type SidebarItem,
  VIEW_ITEMS,
} from "@/components/mail/sidebar-items";
import { SidebarNavItem } from "@/components/mail/sidebar-nav-item";
import { SidebarUser } from "@/components/mail/sidebar-user";
import { countsQuery } from "@/mail/mail-queries";
import { useMailRoute } from "@/mail/use-mail-route";

export function MailSidebar() {
  const { view } = useMailRoute();
  const { data: counts } = useSuspenseQuery(countsQuery);
  const renderItem = (item: SidebarItem) => (
    <SidebarNavItem
      active={item.isActive(view)}
      count={item.count ? counts[item.count] : undefined}
      item={item}
      key={item.label}
    />
  );
  return (
    <Sidebar className="p-0" collapsible="offcanvas" variant="inset">
      <div className="flex h-full flex-col gap-4 px-2 pb-2.5">
        <SidebarBrand />
        <SidebarMenu>{MAILBOX_ITEMS.map(renderItem)}</SidebarMenu>
        <div className="flex flex-col gap-px">
          <p className="px-2 pb-1.5 text-ink-faint text-xs leading-4">Views</p>
          <SidebarMenu>{VIEW_ITEMS.map(renderItem)}</SidebarMenu>
        </div>
        <SidebarUser />
      </div>
    </Sidebar>
  );
}
