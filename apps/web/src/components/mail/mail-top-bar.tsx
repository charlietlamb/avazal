import type { InboxMailbox } from "@avazal/schema/mail";
import type { Tab } from "@avazal/schema/mail-ai";
import { Button } from "@avazal/ui/components/button";
import { useSidebar } from "@avazal/ui/components/ui/sidebar-provider";
import { SidebarSimpleIcon } from "@phosphor-icons/react";
import { MailLink } from "@/components/mail/mail-link";
import { syncLabel } from "@/mail/mailbox-status";
import { TABS } from "@/mail/tabs";

const SEPARATOR = <span className="text-ink-ghost">/</span>;

export function MailTopBar({
  mailboxes,
  subject,
  tab,
}: {
  readonly mailboxes: readonly InboxMailbox[] | null;
  readonly subject: string | null;
  readonly tab: Tab;
}) {
  const { toggleSidebar } = useSidebar();
  return (
    <header className="flex h-11 shrink-0 items-center justify-between gap-4 pr-1.5">
      <nav
        aria-label="Breadcrumb"
        className="flex min-w-0 items-center gap-2 text-[13px] text-ink-muted leading-4"
      >
        <Button
          aria-label="Toggle sidebar"
          className="-ml-1"
          onClick={toggleSidebar}
          size="mail-icon"
          variant="ghost"
        >
          <SidebarSimpleIcon />
        </Button>
        <MailLink className="hover:text-ink" go={{ tab: "needs_reply" }}>
          Inbox
        </MailLink>
        {SEPARATOR}
        <MailLink className="shrink-0 hover:text-ink" go={{ tab }}>
          {TABS[tab].label}
        </MailLink>
        {subject === null ? null : (
          <>
            {SEPARATOR}
            <span className="truncate text-ink">
              {subject || "(no subject)"}
            </span>
          </>
        )}
      </nav>
      {mailboxes === null ? null : (
        <span className="shrink-0 text-ink-muted text-xs leading-4">
          {syncLabel(mailboxes)}
        </span>
      )}
    </header>
  );
}
