import type { InboxPage } from "@avazal/schema/mail";
import type { InboxTab, Tab } from "@avazal/schema/mail-ai";
import { MailLink } from "@/components/mail/mail-link";
import { TabDot } from "@/components/mail/tab-dot";
import { INBOX_TABS, TABS } from "@/mail/tabs";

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
  return (
    <div
      className="flex h-180 shrink-0 flex-col items-center justify-center gap-3.5"
      data-design="empty"
    >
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
      <p className="font-medium text-ink text-sm leading-5">
        {INBOX_TABS[tab].empty}
      </p>
      {elsewhere.length > 0 ? (
        <nav aria-label="Elsewhere" className="flex items-center gap-1.5">
          {elsewhere.map((other) => (
            <MailLink
              className="flex h-[26px] items-center gap-1.5 rounded-sm bg-chip px-2.5 font-medium text-xs leading-4 outline-none hover:bg-selected focus-visible:ring-2 focus-visible:ring-ring/30"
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
    </div>
  );
}
