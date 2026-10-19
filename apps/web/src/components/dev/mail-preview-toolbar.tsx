import { Link } from "@tanstack/react-router";
import {
  FIXTURE_STATES,
  type FixtureState,
} from "@/components/dev/mail-fixtures";
import { ThemeToggle } from "@/components/layout/theme-toggle";

export function MailPreviewToolbar({
  state,
}: {
  readonly state: FixtureState;
}) {
  return (
    <nav
      aria-label="Preview states"
      className="fixed right-4 bottom-4 z-50 flex max-w-[calc(100vw-2rem)] items-center gap-1 overflow-x-auto rounded-lg bg-raised p-1 shadow-menu"
    >
      {FIXTURE_STATES.map((option) => (
        <Link
          aria-current={option === state ? "page" : undefined}
          className="shrink-0 rounded-md px-2 py-1 text-ink-muted text-xs hover:text-ink aria-[current=page]:bg-selected aria-[current=page]:text-ink"
          from="/dev/mail"
          key={option}
          search={(prev) => ({ ...prev, state: option })}
          to="/dev/mail"
        >
          {option}
        </Link>
      ))}
      <ThemeToggle />
    </nav>
  );
}
