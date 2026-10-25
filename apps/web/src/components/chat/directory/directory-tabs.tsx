import { cn } from "@avazal/ui/lib/utils";
import { DIRECTORY_TABS, type DirectoryTab } from "@/chat/chat-view";
import { ChatLink } from "@/components/chat/chat-link";

const LABEL: Readonly<Record<DirectoryTab, string>> = {
  people: "People",
  channels: "Channels",
  groups: "User groups",
  external: "External",
};

export function DirectoryTabs({
  active,
  counts,
}: {
  readonly active: DirectoryTab;
  readonly counts: Readonly<Record<DirectoryTab, number | null>>;
}) {
  return (
    <header className="flex h-8 shrink-0 border-border border-b pr-3 pl-6">
      <nav aria-label="Directory" className="flex flex-1 gap-4.5">
        {DIRECTORY_TABS.map((tab) => (
          <ChatLink
            aria-current={tab === active ? "page" : undefined}
            className={cn(
              "flex h-8 items-center gap-1.25 font-medium text-xs outline-none focus-visible:text-ink",
              tab === active
                ? "text-ink shadow-underline"
                : "text-ink-faint hover:text-ink-muted"
            )}
            key={tab}
            to={{ kind: "directory", tab }}
          >
            {LABEL[tab]}
            <span className="min-w-1.5 text-ink-subtle tabular-nums">
              {counts[tab] ?? ""}
            </span>
          </ChatLink>
        ))}
      </nav>
    </header>
  );
}
