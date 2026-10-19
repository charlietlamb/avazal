import type { InboxPage } from "@avazal/schema/mail";
import { Sidebar } from "@avazal/ui/components/ui/sidebar";
import { SidebarMenu } from "@avazal/ui/components/ui/sidebar-menu";
import { NotepadIcon, TrayIcon } from "@phosphor-icons/react";
import { ComposeButton } from "@/components/mail/compose-button";
import { LabelDot } from "@/components/mail/label-dot";
import { SidebarBrand } from "@/components/mail/sidebar-brand";
import { SidebarNavItem } from "@/components/mail/sidebar-nav-item";
import {
  SidebarUser,
  type SidebarUserInfo,
} from "@/components/mail/sidebar-user";
import { TabDot } from "@/components/mail/tab-dot";
import {
  isFolderView,
  isLabelView,
  isTabView,
  type MailView,
} from "@/mail/mail-view";
import { TAB_ORDER, TABS } from "@/mail/tabs";

export function MailSidebar({
  page,
  user,
  view,
}: {
  readonly page: InboxPage | null;
  readonly user: SidebarUserInfo | null;
  readonly view: MailView | null;
}) {
  const unread = page?.unreadCounts;
  return (
    <Sidebar className="p-0" collapsible="offcanvas" variant="inset">
      <div className="flex h-full flex-col gap-4 px-2 pb-2.5">
        <SidebarBrand />
        <ComposeButton />
        <SidebarMenu>
          <SidebarNavItem
            active={view !== null && isTabView(view)}
            count={unread?.needs_reply || undefined}
            countTone="muted"
            go={{ tab: "needs_reply" }}
            label="Inbox"
            marker={<TrayIcon />}
          />
          <SidebarNavItem
            active={view !== null && isFolderView(view)}
            count={page?.drafts || undefined}
            countTone="brand"
            go={{ folder: "drafts" }}
            label="Drafts"
            marker={<NotepadIcon />}
          />
        </SidebarMenu>
        <div className="flex flex-col gap-px">
          <p className="px-2 pb-1.5 text-ink-faint text-xs leading-4">Views</p>
          <SidebarMenu>
            {TAB_ORDER.map((tab) => (
              <SidebarNavItem
                count={unread?.[tab] || undefined}
                go={{ tab }}
                key={tab}
                label={TABS[tab].label}
                marker={<TabDot tab={tab} />}
              />
            ))}
            {page?.labels.map((label) => (
              <SidebarNavItem
                active={
                  view !== null && isLabelView(view) && view.label === label.id
                }
                count={page.labelUnreadCounts[label.id] || undefined}
                go={{ label: label.id }}
                key={label.id}
                label={label.name}
                marker={<LabelDot color={label.color} />}
              />
            ))}
          </SidebarMenu>
        </div>
        <SidebarUser active={view === null} user={user} />
      </div>
    </Sidebar>
  );
}
