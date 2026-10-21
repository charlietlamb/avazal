import type { InboxPage } from "@avazal/schema/mail";
import { Sidebar } from "@avazal/ui/components/ui/sidebar";
import { SidebarMenu } from "@avazal/ui/components/ui/sidebar-menu";
import {
  CalendarBlankIcon,
  ClockIcon,
  NotepadIcon,
  ShieldCheckIcon,
  TrayIcon,
} from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { memo } from "react";
import { ComposeButton } from "@/components/mail/compose-button";
import { LabelDot } from "@/components/mail/label-dot";
import { SidebarBrand } from "@/components/mail/sidebar-brand";
import {
  SidebarLinkItem,
  SidebarNavItem,
} from "@/components/mail/sidebar-nav-item";
import {
  SidebarUser,
  type SidebarUserInfo,
} from "@/components/mail/sidebar-user";
import { TabDot } from "@/components/mail/tab-dot";
import { PeopleSection } from "@/contacts/people-section";
import { scheduledQuery } from "@/mail/mail-queries";
import {
  isInFolder,
  isLabelView,
  isScheduledView,
  isTabView,
  type MailView,
  SCHEDULED_VIEW,
  viewKey,
} from "@/mail/mail-view";
import { TAB_ORDER, TABS } from "@/mail/tabs";

interface MailSidebarProps {
  readonly calendar?: boolean;
  readonly page: InboxPage | null;
  readonly user: SidebarUserInfo | null;
  readonly view: MailView | null;
}

const sidebarKey = ({ page, view }: MailSidebarProps) =>
  JSON.stringify([
    view === null ? null : viewKey(view),
    page?.unreadCounts,
    page?.drafts,
    page?.rescue,
    page?.labels,
    page?.labelUnreadCounts,
  ]);

export const MailSidebar = memo(
  function MailSidebar({
    calendar = false,
    page,
    user,
    view,
  }: MailSidebarProps) {
    const unread = page?.unreadCounts;
    const scheduled = useQuery(scheduledQuery()).data?.length;
    return (
      <Sidebar className="p-0" collapsible="offcanvas" variant="inset">
        <div className="flex h-full flex-col gap-4 px-2 pb-2.5">
          <SidebarBrand />
          <ComposeButton />
          <div className="-mx-2 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-2">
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
                active={view !== null && isInFolder(view, "drafts")}
                count={page?.drafts || undefined}
                countTone="brand"
                go={{ folder: "drafts" }}
                label="Drafts"
                marker={<NotepadIcon />}
              />
              <SidebarNavItem
                active={view !== null && isScheduledView(view)}
                count={scheduled || undefined}
                countTone="muted"
                go={SCHEDULED_VIEW}
                label="Scheduled"
                marker={<ClockIcon />}
              />
              <SidebarLinkItem
                active={calendar}
                label="Calendar"
                marker={<CalendarBlankIcon />}
                to="/calendar"
              />
            </SidebarMenu>
            <div className="flex flex-col gap-px">
              <p className="px-2 pb-1.5 text-ink-faint text-xs leading-4">
                Views
              </p>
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
                      view !== null &&
                      isLabelView(view) &&
                      view.label === label.id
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
            {page?.rescue ? (
              <SidebarMenu>
                <SidebarNavItem
                  active={view !== null && isInFolder(view, "rescue")}
                  count={page.rescue}
                  countTone="muted"
                  go={{ folder: "rescue" }}
                  label="Possibly not spam"
                  marker={<ShieldCheckIcon />}
                />
              </SidebarMenu>
            ) : null}
            {page ? <PeopleSection /> : null}
          </div>
          <SidebarUser active={view === null && !calendar} user={user} />
        </div>
      </Sidebar>
    );
  },
  (previous, next) =>
    previous.user === next.user &&
    previous.calendar === next.calendar &&
    sidebarKey(previous) === sidebarKey(next)
);
