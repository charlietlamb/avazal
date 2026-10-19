import type { TabCounts } from "@avazal/schema/mail-ai";
import { Sidebar } from "@avazal/ui/components/ui/sidebar";
import { SidebarMenu } from "@avazal/ui/components/ui/sidebar-menu";
import { TrayIcon } from "@phosphor-icons/react";
import { SidebarBrand } from "@/components/mail/sidebar-brand";
import { SidebarNavItem } from "@/components/mail/sidebar-nav-item";
import { SidebarUser } from "@/components/mail/sidebar-user";
import { TabDot } from "@/components/mail/tab-dot";
import { TAB_ORDER, TABS } from "@/mail/tabs";

export function MailSidebar({
  counts,
  userName,
}: {
  readonly counts: TabCounts | null;
  readonly userName: string | null;
}) {
  return (
    <Sidebar className="p-0" collapsible="offcanvas" variant="inset">
      <div className="flex h-full flex-col gap-4 px-2 pb-2.5">
        <SidebarBrand />
        <SidebarMenu>
          <SidebarNavItem
            active
            count={counts?.needs_reply}
            emphasis
            label="Inbox"
            marker={<TrayIcon className="text-ink-secondary" />}
            tab="needs_reply"
          />
        </SidebarMenu>
        <div className="flex flex-col gap-px">
          <p className="px-2 pb-1.5 text-ink-faint text-xs leading-4">Views</p>
          <SidebarMenu>
            {TAB_ORDER.map((tab) => (
              <SidebarNavItem
                count={counts?.[tab]}
                key={tab}
                label={TABS[tab].label}
                marker={<TabDot tab={tab} />}
                tab={tab}
              />
            ))}
          </SidebarMenu>
        </div>
        <SidebarUser name={userName} />
      </div>
    </Sidebar>
  );
}
