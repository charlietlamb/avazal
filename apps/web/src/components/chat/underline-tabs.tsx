import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
import type { ChatView } from "@/chat/chat-view";
import { DotsIcon } from "@/components/chat/chat-icons";
import { ChatLink } from "@/components/chat/chat-link";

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
  note,
  tabs,
}: {
  readonly label: string;
  readonly note?: ReactNode;
  readonly tabs: readonly UnderlineTab[];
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
            {tab.count === undefined ? null : (
              <span className="min-w-1.5 text-ink-subtle tabular-nums">
                {countText(tab.count)}
              </span>
            )}
          </ChatLink>
        ))}
      </nav>
      {note}
      <button
        aria-label={`${label} options`}
        className="flex size-5 shrink-0 items-center justify-center self-center rounded-tile text-ink-faint hover:bg-alpha-4 [&_svg]:size-3"
        type="button"
      >
        <DotsIcon />
      </button>
    </header>
  );
}
