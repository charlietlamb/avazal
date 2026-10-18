import { Link } from "@tanstack/react-router";
import { INBOX_TABS, type ViewId } from "@/mail/views";

export function InboxTabs({ view }: { readonly view: ViewId }) {
  return (
    <nav aria-label="Inbox" className="flex items-center gap-1">
      {INBOX_TABS.map((tab) => (
        <Link
          aria-current={tab.id === view ? "page" : undefined}
          className="flex h-[26px] items-center rounded-md px-2.5 text-[13px] text-ink-muted leading-4 hover:text-ink aria-[current=page]:bg-selected aria-[current=page]:text-ink"
          key={tab.id}
          params={{ view: tab.id }}
          to="/mail/$view"
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
