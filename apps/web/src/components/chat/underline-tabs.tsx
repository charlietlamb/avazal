import { cn } from "@avazal/ui/lib/utils";
import type { ChatView } from "@/chat/chat-view";
import { ChatLink } from "@/components/chat/chat-link";
import { TabCount } from "@/components/chat/tab-count";

export interface UnderlineTab {
  readonly active: boolean;
  readonly count?: number | null;
  readonly label: string;
  readonly to: ChatView;
}

const countText = (count: number | null): string =>
  count === null || count === 0 ? "" : String(count);

export function UnderlineTabs({
  label,
  tabs,
}: {
  readonly label: string;
  readonly tabs: readonly UnderlineTab[];
}) {
  return (
    <nav aria-label={label} className="flex flex-1 gap-4.5 self-stretch">
      {tabs.map((tab) => (
        <ChatLink
          aria-current={tab.active ? "page" : undefined}
          className={cn(
            "flex h-8 items-center gap-1.25 font-medium text-xs outline-none focus-visible:text-ink",
            tab.active
              ? "text-ink shadow-underline"
              : "text-ink-faint hover:text-ink-muted"
          )}
          key={tab.label}
          to={tab.to}
        >
          {tab.label}
          {tab.count === undefined ? null : (
            <TabCount className="min-w-1.5">{countText(tab.count)}</TabCount>
          )}
        </ChatLink>
      ))}
    </nav>
  );
}
