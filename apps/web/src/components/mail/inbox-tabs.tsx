import type { Tab } from "@avazal/schema/mail-ai";
import { MailLink } from "@/components/mail/mail-link";
import { TAB_ORDER, TABS } from "@/mail/tabs";

export function InboxTabs({ tab }: { readonly tab: Tab }) {
  return (
    <nav aria-label="Inbox" className="flex items-center gap-1">
      {TAB_ORDER.map((id) => (
        <MailLink
          aria-current={id === tab ? "page" : undefined}
          className="flex h-[26px] items-center rounded-sm px-2.5 text-[13px] text-ink-muted leading-4 hover:text-ink aria-[current=page]:bg-selected aria-[current=page]:text-ink"
          go={{ tab: id }}
          key={id}
        >
          {TABS[id].label}
        </MailLink>
      ))}
    </nav>
  );
}
