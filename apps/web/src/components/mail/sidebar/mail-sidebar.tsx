import { PanelFrame } from "@avazal/ui/components/panel-frame/panel-frame";
import { Sidebar } from "@avazal/ui/components/ui/sidebar/sidebar";
import { memo } from "react";
import { MailAccountMenu } from "@/components/mail/sidebar/mail-account-menu";
import { MailFolders } from "@/components/mail/sidebar/mail-folders";
import { MailSidebarHead } from "@/components/mail/sidebar/mail-sidebar-head";
import {
  activeItem,
  type MailSidebarProps,
  sameSidebarProps,
} from "@/components/mail/sidebar/mail-sidebar-props";
import { MailboxGroup } from "@/components/mail/sidebar/mailbox-group";
import { AppRail } from "@/components/shell/rail/app-rail";
import { RailPlusButton } from "@/components/shell/rail/rail-plus-button";
import { railCount } from "@/components/shell/rail/rail-spaces";
import { startAddAccount } from "@/errors/show-error-toast";
import { useDesktopAttention } from "@/lib/desktop/use-desktop-attention";
import { inboxUnread } from "@/mail/inbox/inbox-unread";
import { mailboxOf } from "@/mail/state/mail-view";
import { useChatRailUnread } from "@/tabs/unread/use-chat-rail-unread";

export const MailSidebar = memo(function MailSidebar({
  now,
  page,
  scheduled,
  user,
  view,
}: MailSidebarProps) {
  const active = activeItem(view);
  const mailbox = view === null ? undefined : mailboxOf(view);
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
          unread={{ chat: chatUnread, mail: railCount(inboxUnread(page)) }}
        />
        <PanelFrame.Sidebar data-design="sidebar">
          <MailSidebarHead />
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-2 pb-2.5">
            {page?.mailboxes.length === 0 ? null : (
              <MailFolders
                active={active}
                inboxActive={active === "inbox" && mailbox === undefined}
                page={page}
                scheduled={scheduled}
              />
            )}
            {page === null || page.mailboxes.length === 0 ? null : (
              <MailboxGroup mailboxes={page.mailboxes} selected={mailbox} />
            )}
          </div>
        </PanelFrame.Sidebar>
      </div>
    </Sidebar>
  );
}, sameSidebarProps);
