import type { InboxMailbox } from "@avazal/schema/mail";
import type { SmartLabel } from "@avazal/schema/mail-ai";
import { Button } from "@avazal/ui/components/button";
import { useSidebar } from "@avazal/ui/components/ui/sidebar-provider";
import { SidebarSimpleIcon } from "@phosphor-icons/react";
import { MailLink } from "@/components/mail/mail-link";
import { SyncStatus } from "@/components/mail/sync-status";
import { isTabView, type MailView, viewTitle } from "@/mail/mail-view";

const SEPARATOR = <span className="text-ink-ghost">/</span>;

export function MailTopBar({
  label,
  mailboxes,
  subject,
  view,
}: {
  readonly label: SmartLabel | null;
  readonly mailboxes: readonly InboxMailbox[] | null;
  readonly subject: string | null;
  readonly view: MailView;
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
        {isTabView(view) ? (
          <>
            <MailLink className="hover:text-ink" go={{ tab: "needs_reply" }}>
              Inbox
            </MailLink>
            {SEPARATOR}
          </>
        ) : null}
        <MailLink
          className="max-w-48 shrink-0 truncate hover:text-ink"
          go={view}
        >
          {viewTitle(view, label)}
        </MailLink>
        {subject === null ? null : (
          <>
            {SEPARATOR}
            <span className="truncate text-ink" dir="auto">
              {subject || "(no subject)"}
            </span>
          </>
        )}
      </nav>
      {mailboxes === null ? null : <SyncStatus mailboxes={mailboxes} />}
    </header>
  );
}
