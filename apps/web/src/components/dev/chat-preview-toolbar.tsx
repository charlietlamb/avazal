import { Link } from "@tanstack/react-router";
import {
  CHAT_FIXTURE_STATES,
  type ChatFixtureState,
} from "@/components/dev/chat-fixtures";
import { ThemeToggle } from "@/components/layout/theme-toggle";

export function ChatPreviewToolbar({
  state,
}: {
  readonly state: ChatFixtureState;
}) {
  return (
    <nav
      aria-label="Preview states"
      className="fixed right-4 bottom-4 z-50 flex max-w-[calc(100vw-2rem)] items-center gap-1 overflow-x-auto rounded-lg bg-raised p-1 shadow-menu"
    >
      {CHAT_FIXTURE_STATES.map((option) => (
        <Link
          aria-current={option === state ? "page" : undefined}
          className="shrink-0 rounded-md px-2 py-1 text-ink-muted text-xs hover:text-ink aria-[current=page]:bg-selected aria-[current=page]:text-ink"
          from="/dev/chat"
          key={option}
          search={(prev) => ({ ...prev, state: option })}
          to="/dev/chat"
        >
          {option}
        </Link>
      ))}
      <ThemeToggle />
    </nav>
  );
}
