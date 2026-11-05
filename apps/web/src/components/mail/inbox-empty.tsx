import type { InboxPage } from "@avazal/schema/mail";
import type { InboxTab, Tab } from "@avazal/schema/mail-ai";
import { EmptyState } from "@avazal/ui/components/empty-state";
import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { cn } from "@avazal/ui/lib/utils";
import { MailLink } from "@/components/mail/mail-link";
import { InboxIcon } from "@/components/mail/nav-icons";
import { TabDot } from "@/components/mail/tab-dot";
import { type FirstSync, firstSync } from "@/mail/mailbox-status";
import { INBOX_TABS, TABS } from "@/mail/tabs";

const SYNCING: Record<
  FirstSync,
  { readonly detail: string; readonly title: string }
> = {
  importing: {
    title: "Importing the last 30 days",
    detail: "Threads show up here as they arrive.",
  },
  sorting: {
    title: "Sorting your mail",
    detail: "This tab fills in as each thread is sorted.",
  },
};

function DoneGlyph() {
  return (
    <svg
      aria-hidden="true"
      className="size-7 text-ink-subtle"
      viewBox="0 0 24 24"
    >
      <path
        d="M12 2.5a9.5 9.5 0 1 1 0 19 9.5 9.5 0 1 1 0-19zM7.8 12.4l3.1 3.1 5.6-6.1-1.2-1.1-4.4 4.8-1.9-1.9z"
        fill="currentColor"
        fillRule="evenodd"
      />
    </svg>
  );
}

const ELSEWHERE: Record<InboxTab, readonly Tab[]> = {
  all: [],
  needs_reply: ["updates", "waiting"],
  waiting: ["needs_reply", "updates"],
  updates: ["needs_reply", "waiting"],
  other: ["needs_reply", "updates"],
};

export function InboxEmpty({
  page,
  tab,
}: {
  readonly page: InboxPage;
  readonly tab: InboxTab;
}) {
  const elsewhere = ELSEWHERE[tab].filter((other) => page.counts[other] > 0);
  const phase = firstSync(page.mailboxes);
  const syncing = phase === null ? null : SYNCING[phase];
  return (
    <EmptyState data-design="empty" variant="inbox">
      <EmptyState.Icon>
        {syncing ? (
          <InboxIcon className="size-7 text-ink-subtle" />
        ) : (
          <DoneGlyph />
        )}
      </EmptyState.Icon>
      <EmptyState.Content>
        <EmptyState.Title>
          {syncing?.title ?? INBOX_TABS[tab].empty}
        </EmptyState.Title>
        {syncing ? (
          <EmptyState.Description>{syncing.detail}</EmptyState.Description>
        ) : null}
      </EmptyState.Content>
      {elsewhere.length > 0 ? (
        <nav aria-label="Elsewhere" className="flex items-center gap-1.5">
          {elsewhere.map((other) => (
            <MailLink
              className={cn(
                "flex h-6.5 items-center gap-1.5 rounded-sm bg-chip px-2.5 font-medium text-xs leading-4 outline-none hover:bg-selected",
                FOCUS_RING
              )}
              go={{ tab: other }}
              key={other}
            >
              <TabDot tab={other} />
              <span className="text-ink-muted">{TABS[other].label}</span>
              <span className="text-ink-subtle">{page.counts[other]}</span>
            </MailLink>
          ))}
        </nav>
      ) : null}
    </EmptyState>
  );
}
