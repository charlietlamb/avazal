import type { InboxPage } from "@avazal/schema/mail";
import { Sidebar } from "@avazal/ui/components/ui/sidebar";
import { SidebarMenu } from "@avazal/ui/components/ui/sidebar-menu";
import {
  CalendarBlankIcon,
  ClockIcon,
  NotepadIcon,
  PencilSimpleIcon,
  ShieldCheckIcon,
  TrayIcon,
} from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { memo } from "react";
import { KeyTiles } from "@/components/mail/key-tiles";
import { LabelDot } from "@/components/mail/label-dot";
import { SidebarBrand } from "@/components/mail/sidebar-brand";
import {
  SidebarActionItem,
  SidebarLinkItem,
  SidebarNavItem,
} from "@/components/mail/sidebar-nav-item";
import { SidebarPeople } from "@/components/mail/sidebar-people";
import {
  SidebarUser,
  type SidebarUserInfo,
} from "@/components/mail/sidebar-user";
import { TabDot } from "@/components/mail/tab-dot";
import { keysFor } from "@/mail/keymap";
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
import { useRunCommand } from "@/mail/use-run-command";

interface MailSidebarProps {
  readonly calendar?: boolean;
  readonly now: Date;
  readonly page: InboxPage | null;
  readonly threadId?: string | null;
  readonly user: SidebarUserInfo | null;
  readonly view: MailView | null;
}

const sidebarKey = ({
  calendar,
  now,
  page,
  threadId,
  view,
}: MailSidebarProps) =>
  JSON.stringify([
    calendar,
    now.getTime(),
    threadId,
    view === null ? null : viewKey(view),
    page?.unreadCounts,
    page?.drafts,
    page?.rescue,
    page?.labels,
    page?.labelUnreadCounts,
  ]);

const SECTION_TITLE =
  "flex h-7 items-center px-2 font-medium text-ink-faint text-xs leading-4";

export const MailSidebar = memo(
  function MailSidebar({
    calendar = false,
    now,
    page,
    threadId = null,
    user,
    view,
  }: MailSidebarProps) {
    const run = useRunCommand();
    const unread = page?.unreadCounts;
    const scheduled = useQuery(scheduledQuery()).data?.length;
    const inInbox = view !== null && isTabView(view) && threadId === null;
    return (
      <Sidebar className="p-0" collapsible="offcanvas" variant="inset">
        <div className="flex h-full flex-col gap-2.5 px-2 pb-2.5">
          <SidebarBrand />
          <div className="-mx-2 flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-2">
            <SidebarMenu>
              <SidebarActionItem
                label="New email"
                marker={<PencilSimpleIcon weight="fill" />}
                onClick={() => run("compose.open")}
                trailing={
                  <KeyTiles keys={[keysFor("compose.open")]} variant="muted" />
                }
              />
              <SidebarNavItem
                active={inInbox}
                count={unread?.needs_reply || undefined}
                go={{ tab: "needs_reply" }}
                label="Inbox"
                marker={<TrayIcon weight="fill" />}
              />
              <SidebarLinkItem
                active={calendar}
                label="Calendar"
                marker={<CalendarBlankIcon weight="fill" />}
                to="/calendar"
              />
              <SidebarNavItem
                active={view !== null && isInFolder(view, "drafts")}
                count={page?.drafts || undefined}
                go={{ folder: "drafts" }}
                label="Drafts"
                marker={<NotepadIcon weight="fill" />}
              />
              <SidebarNavItem
                active={view !== null && isScheduledView(view)}
                count={scheduled || undefined}
                go={SCHEDULED_VIEW}
                label="Scheduled"
                marker={<ClockIcon weight="fill" />}
              />
              {page?.rescue ? (
                <SidebarNavItem
                  active={view !== null && isInFolder(view, "rescue")}
                  count={page.rescue}
                  go={{ folder: "rescue" }}
                  label="Possibly not spam"
                  marker={<ShieldCheckIcon weight="fill" />}
                />
              ) : null}
            </SidebarMenu>
            <div className="mx-2 h-px shrink-0 bg-border" />
            <SidebarPeople now={now} threadId={threadId} />
            <section aria-label="Views" className="flex flex-col gap-px">
              <p className={SECTION_TITLE}>Views</p>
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
            </section>
          </div>
          <SidebarUser active={view === null && !calendar} user={user} />
        </div>
      </Sidebar>
    );
  },
  (previous, next) =>
    previous.user === next.user && sidebarKey(previous) === sidebarKey(next)
);
