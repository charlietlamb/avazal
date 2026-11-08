import type { InboxTab, Tab } from "@avazal/schema/mail/ai";
import type { InboxPage } from "@avazal/schema/mail/api/inbox";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { InboxIcon } from "@/components/icons/app-icons";
import { DoneGlyph } from "@/components/mail/labels/done-glyph";
import { MailLink } from "@/components/mail/shell/mail-link";
import { TabDot } from "@/components/mail/tabs/tab-dot";
import { type FirstSync, firstSync } from "@/mail/data/mailbox-status";
import { INBOX_TABS, TABS } from "@/mail/inbox/tabs";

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
