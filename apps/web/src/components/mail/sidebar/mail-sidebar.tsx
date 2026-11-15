import { KbdKeys } from "@avazal/ui/components/kbd";
import { SidebarItem } from "@avazal/ui/components/sidebar-item/sidebar-item";
import { Sidebar } from "@avazal/ui/components/ui/sidebar/sidebar";
import { SidebarMenu } from "@avazal/ui/components/ui/sidebar/sidebar-menu";
import { ShieldCheckIcon } from "@phosphor-icons/react";
import { memo } from "react";
import { CONNECTABLE } from "@/chat/connect/provider-display";
import {
  ComposeIcon,
  DraftsIcon,
  InboxIcon,
  ScheduledIcon,
} from "@/components/icons/app-icons";
import { MailAccountMenu } from "@/components/mail/sidebar/mail-account-menu";
import { MailNavItem } from "@/components/mail/sidebar/mail-nav-item";
import {
  activeItem,
  type MailSidebarProps,
  sameSidebarProps,
} from "@/components/mail/sidebar/mail-sidebar-props";
import { SidebarBrand } from "@/components/mail/sidebar/sidebar-brand";
import { SidebarPeople } from "@/components/mail/sidebar/sidebar-people";
import { SIDEBAR_PANEL } from "@/components/shell/app-sidebar-style";
import { AppRail } from "@/components/shell/rail/app-rail";
import { RailPlusButton } from "@/components/shell/rail/rail-plus-button";
import { startAddAccount } from "@/errors/show-error-toast";
import { useFirstKeysOf } from "@/keyboard/keyboard-store";
import { useDesktopAttention } from "@/lib/desktop/use-desktop-attention";
import { useRunCommand } from "@/mail/commands/use-run-command";
import { inboxUnread } from "@/mail/inbox/inbox-unread";
import { SCHEDULED_VIEW } from "@/mail/state/mail-view";
import { useChatRailUnread } from "@/tabs/unread/use-chat-rail-unread";

export const MailSidebar = memo(function MailSidebar({
  now,
  page,
  user,
  view,
}: MailSidebarProps) {
  const run = useRunCommand();
  const composeKeys = useFirstKeysOf(["compose.open"]);
  const active = activeItem(view);
  const chatUnread = useChatRailUnread();
  useDesktopAttention(page?.counts.needs_reply);
  return (
    <Sidebar>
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
                  <KbdKeys keys={composeKeys} />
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
}, sameSidebarProps);
