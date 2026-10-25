import type { InboxPage } from "@avazal/schema/mail";
import { Sidebar } from "@avazal/ui/components/ui/sidebar";
import { SidebarMenu } from "@avazal/ui/components/ui/sidebar-menu";
import { ShieldCheckIcon } from "@phosphor-icons/react";
import { memo } from "react";
import { KeyTiles } from "@/components/mail/key-tiles";
import {
  CalendarIcon,
  ComposeIcon,
  DraftsIcon,
  InboxIcon,
  ScheduledIcon,
} from "@/components/mail/nav-icons";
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
import { useDesktopAttention } from "@/lib/use-desktop-attention";
import { keysFor } from "@/mail/keymap";
import {
  isInFolder,
  isLabelView,
  isScheduledView,
  isTabView,
  type MailView,
  SCHEDULED_VIEW,
  viewKey,
} from "@/mail/mail-view";
import { useRunCommand } from "@/mail/use-run-command";

interface MailSidebarProps {
  readonly calendar?: boolean;
  readonly now: Date;
  readonly page: InboxPage | null;
  readonly user: SidebarUserInfo | null;
  readonly view: MailView | null;
}

const sidebarKey = ({ calendar, now, page, view }: MailSidebarProps) =>
  JSON.stringify([
    calendar,
    now.getTime(),
    view === null ? null : viewKey(view),
    page?.counts.needs_reply,
    page?.drafts,
    page?.rescue,
  ]);

const inInbox = (view: MailView | null) =>
  view !== null && (isTabView(view) || isLabelView(view));

export const MailSidebar = memo(
  function MailSidebar({
    calendar = false,
    now,
    page,
    user,
    view,
  }: MailSidebarProps) {
    const run = useRunCommand();
    useDesktopAttention(page?.counts.needs_reply);
    return (
      <Sidebar className="p-0" collapsible="offcanvas" variant="inset">
        <div className="flex h-full flex-col pt-2" data-design="sidebar">
          <SidebarBrand />
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
            <SidebarMenu className="gap-px px-2 pt-1.5 pb-2.5">
              <SidebarActionItem
                design="nav-compose"
                label="New email"
                marker={<ComposeIcon />}
                onClick={() => run("compose.open")}
                trailing={
                  <KeyTiles keys={[keysFor("compose.open")]} variant="muted" />
                }
              />
              <SidebarNavItem
                active={inInbox(view)}
                count={page?.counts.needs_reply || undefined}
                design="nav-inbox"
                go={{ tab: "all" }}
                label="Inbox"
                marker={<InboxIcon />}
              />
              <SidebarLinkItem
                active={calendar}
                design="nav-calendar"
                label="Calendar"
                marker={<CalendarIcon />}
                to="/calendar"
              />
              <SidebarNavItem
                active={view !== null && isInFolder(view, "drafts")}
                count={page?.drafts || undefined}
                design="nav-drafts"
                go={{ folder: "drafts" }}
                label="Drafts"
                marker={<DraftsIcon />}
              />
              <SidebarNavItem
                active={view !== null && isScheduledView(view)}
                count={undefined}
                design="nav-scheduled"
                go={SCHEDULED_VIEW}
                label="Scheduled"
                marker={<ScheduledIcon />}
              />
              {page?.rescue ? (
                <SidebarNavItem
                  active={view !== null && isInFolder(view, "rescue")}
                  count={page.rescue}
                  design="nav-rescue"
                  go={{ folder: "rescue" }}
                  label="Possibly not spam"
                  marker={<ShieldCheckIcon weight="fill" />}
                />
              ) : null}
            </SidebarMenu>
            {page === null ? null : (
              <>
                <div className="mx-4 h-px shrink-0 bg-border-subtle" />
                <SidebarPeople now={now} />
              </>
            )}
          </div>
          <SidebarUser active={view === null && !calendar} user={user} />
        </div>
      </Sidebar>
    );
  },
  (previous, next) =>
    previous.user === next.user && sidebarKey(previous) === sidebarKey(next)
);
