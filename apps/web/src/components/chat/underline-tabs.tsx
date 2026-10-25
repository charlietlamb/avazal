import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import type { ChatView } from "@/chat/chat-view";
import { ChatLink } from "@/components/chat/chat-link";

export interface UnderlineTab {
  readonly active: boolean;
  readonly count: number | null;
  readonly label: string;
  readonly to: ChatView;
}

export function UnderlineTabs({
  label,
  tabs,
  trailing,
}: {
  readonly label: string;
  readonly tabs: readonly UnderlineTab[];
  readonly trailing?: ReactNode;
}) {
  return (
    <header className="flex h-8 shrink-0 gap-2.5 border-border border-b pr-3 pl-6">
      <nav aria-label={label} className="flex flex-1 gap-4.5">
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
            <span className="min-w-1.5 text-ink-subtle tabular-nums">
              {tab.count === null || tab.count === 0 ? "" : tab.count}
            </span>
          </ChatLink>
        ))}
      </nav>
      {trailing}
    </header>
  );
}
