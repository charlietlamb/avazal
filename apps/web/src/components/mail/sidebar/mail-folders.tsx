import { SidebarMenu } from "@avazal/ui/components/ui/sidebar/sidebar-menu";
import {
  DraftsIcon,
  InboxIcon,
  ScheduledIcon,
  SentIcon,
} from "@/components/icons/app-icons";
import { MailNavItem } from "@/components/mail/sidebar/mail-nav-item";
import type {
  ActiveItem,
  MailSidebarProps,
} from "@/components/mail/sidebar/mail-sidebar-props";
import { SCHEDULED_VIEW } from "@/mail/state/mail-view";

export function MailFolders({
  active,
  inboxActive,
  page,
  scheduled,
}: Pick<MailSidebarProps, "page" | "scheduled"> & {
  readonly active: ActiveItem;
  readonly inboxActive: boolean;
}) {
  return (
    <SidebarMenu className="gap-px pt-1">
      <MailNavItem
        active={inboxActive}
        count={page?.counts.needs_reply ?? 0}
        design="nav-inbox"
        go={{ tab: "needs_reply" }}
        icon={<InboxIcon />}
      >
        Inbox
      </MailNavItem>
      <MailNavItem
        active={active === "drafts"}
        count={page?.drafts ?? 0}
        design="nav-drafts"
        go={{ folder: "drafts" }}
        icon={<DraftsIcon />}
      >
        Drafts
      </MailNavItem>
      <MailNavItem
        active={active === "scheduled"}
        count={scheduled ?? 0}
        design="nav-scheduled"
        go={SCHEDULED_VIEW}
        icon={<ScheduledIcon />}
      >
        Scheduled
      </MailNavItem>
      <MailNavItem
        active={active === "sent"}
        design="nav-sent"
        go={{ folder: "sent" }}
        icon={<SentIcon />}
      >
        Sent
      </MailNavItem>
    </SidebarMenu>
  );
}
