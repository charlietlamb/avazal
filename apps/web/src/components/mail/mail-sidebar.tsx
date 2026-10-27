import type { InboxPage } from "@avazal/schema/mail";
import { KbdKeys } from "@avazal/ui/components/kbd";
import { SidebarItem } from "@avazal/ui/components/sidebar-item";
import { Sidebar } from "@avazal/ui/components/ui/sidebar";
import { SidebarMenu } from "@avazal/ui/components/ui/sidebar-menu";
import { ShieldCheckIcon } from "@phosphor-icons/react";
import { memo } from "react";
import { CONNECTABLE } from "@/chat/provider-display";
import { MailAccountMenu } from "@/components/mail/mail-account-menu";
import { MailNavItem } from "@/components/mail/mail-nav-item";
import {
  ComposeIcon,
  DraftsIcon,
  InboxIcon,
  ScheduledIcon,
} from "@/components/mail/nav-icons";
import { SidebarBrand } from "@/components/mail/sidebar-brand";
import { SidebarPeople } from "@/components/mail/sidebar-people";
import type { SidebarUserInfo } from "@/components/shell/account-menu-items";
import { AppRail } from "@/components/shell/app-rail";
import { SIDEBAR_PANEL } from "@/components/shell/app-sidebar-style";
import { RailPlusButton } from "@/components/shell/rail-plus-button";
import { startAddAccount } from "@/errors/show-error-toast";
import { useDesktopAttention } from "@/lib/use-desktop-attention";
import { inboxUnread } from "@/mail/inbox-unread";
import { keysFor } from "@/mail/keymap";
import {
  isInFolder,
  isLabelView,
  isScheduledView,
  isTabView,
  type MailView,
  SCHEDULED_VIEW,
} from "@/mail/mail-view";
import { useRunCommand } from "@/mail/use-run-command";
import { useChatRailUnread } from "@/tabs/use-chat-rail-unread";

interface MailSidebarProps {
  readonly now: Date;
  readonly page: InboxPage | null;
  readonly user: SidebarUserInfo | null;
  readonly view: MailView | null;
}

type ActiveItem = "none" | "mail" | "inbox" | "drafts" | "scheduled" | "rescue";

const activeItem = (view: MailView | null): ActiveItem => {
  if (view === null) {
    return "none";
  }
  if (isTabView(view) || isLabelView(view)) {
    return "inbox";
  }
  if (isInFolder(view, "drafts")) {
    return "drafts";
  }
  if (isScheduledView(view)) {
    return "scheduled";
  }
  return isInFolder(view, "rescue") ? "rescue" : "mail";
};

const sidebarKey = ({ now, page, view }: MailSidebarProps) =>
  JSON.stringify([
    now.getTime(),
    activeItem(view),
    page?.counts.needs_reply,
    page?.drafts,
    page?.rescue,
  ]);

export const MailSidebar = memo(
  function MailSidebar({ now, page, user, view }: MailSidebarProps) {
    const run = useRunCommand();
    const active = activeItem(view);
    const chatUnread = useChatRailUnread();
    useDesktopAttention(page?.counts.needs_reply);
    return (
      <Sidebar className="p-0" collapsible="offcanvas" variant="inset">
        <div className="flex h-full">
          <AppRail
            account={<MailAccountMenu user={user} />}
            active={active === "none" ? null : "mail"}
            now={now}
            plus={
              <RailPlusButton label="Add account" onClick={startAddAccount} />
            }
            provider={CONNECTABLE}
            unread={{ chat: chatUnread, mail: inboxUnread(page) }}
          />
          <div className={SIDEBAR_PANEL} data-design="sidebar">
            <SidebarBrand user={user} />
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
              <SidebarMenu className="gap-px px-2 pt-1.5 pb-2.5">
                <SidebarItem>
                  <SidebarItem.Button
                    data-design="nav-compose"
                    onClick={() => run("compose.open")}
                  >
                    <SidebarItem.Icon>
                      <ComposeIcon />
                    </SidebarItem.Icon>
                    <SidebarItem.Label>New email</SidebarItem.Label>
                    <KbdKeys keys={[keysFor("compose.open")]} />
                  </SidebarItem.Button>
                </SidebarItem>
                <MailNavItem
                  active={active === "inbox"}
                  count={page?.counts.needs_reply || undefined}
                  design="nav-inbox"
                  go={{ tab: "all" }}
                  icon={<InboxIcon />}
                >
                  Inbox
                </MailNavItem>
                <MailNavItem
                  active={active === "drafts"}
                  count={page?.drafts || undefined}
                  design="nav-drafts"
                  go={{ folder: "drafts" }}
                  icon={<DraftsIcon />}
                >
                  Drafts
                </MailNavItem>
                <MailNavItem
                  active={active === "scheduled"}
                  design="nav-scheduled"
                  go={SCHEDULED_VIEW}
                  icon={<ScheduledIcon />}
                >
                  Scheduled
                </MailNavItem>
                {page?.rescue ? (
                  <MailNavItem
                    active={active === "rescue"}
                    count={page.rescue}
                    design="nav-rescue"
                    go={{ folder: "rescue" }}
                    icon={<ShieldCheckIcon weight="fill" />}
                  >
                    Possibly not spam
                  </MailNavItem>
                ) : null}
              </SidebarMenu>
              {page === null ? null : (
                <>
                  <div className="mx-4 h-px shrink-0 bg-border-subtle" />
                  <SidebarPeople now={now} />
                </>
              )}
            </div>
          </div>
        </div>
      </Sidebar>
    );
  },
  (previous, next) =>
    previous.user === next.user && sidebarKey(previous) === sidebarKey(next)
);
