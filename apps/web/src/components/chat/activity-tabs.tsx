import { cn } from "@avazal/ui/lib/utils";
import { ACTIVITY_TABS, type ShownActivityTab } from "@/chat/chat-view";
import { DotsIcon } from "@/components/chat/chat-icons";
import { ChatLink } from "@/components/chat/chat-link";

const LABEL: Record<ShownActivityTab, string> = {
  all: "All",
  dms: "DMs",
  mentions: "Mentions",
  threads: "Threads",
};

export function ActivityTabs({
  active,
  counts,
}: {
  readonly active: ShownActivityTab;
  readonly counts: Readonly<Record<ShownActivityTab, number | null>>;
}) {
  return (
    <header className="flex h-8 shrink-0 gap-2.5 border-border border-b pr-3 pl-6">
      <nav className="flex flex-1 gap-4.5">
        {ACTIVITY_TABS.map((tab) => (
          <ChatLink
            aria-current={tab === active ? "page" : undefined}
            className={cn(
              "flex h-8 items-center gap-1.25 font-medium text-xs outline-none focus-visible:text-ink",
              tab === active
                ? "text-ink shadow-underline"
                : "text-ink-faint hover:text-ink-muted"
            )}
            key={tab}
            to={{ kind: "activity", tab }}
          >
            {LABEL[tab]}
            <span className="min-w-1.5 text-ink-subtle tabular-nums">
              {counts[tab] ?? ""}
            </span>
          </ChatLink>
        ))}
      </nav>
      <button
        aria-label="Activity options"
        className="flex size-5 shrink-0 items-center justify-center self-center rounded-tile text-ink-faint hover:bg-alpha-4 [&_svg]:size-3"
        type="button"
      >
        <DotsIcon />
      </button>
    </header>
  );
}
