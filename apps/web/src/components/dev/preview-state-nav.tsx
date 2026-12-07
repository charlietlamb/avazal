import { Link } from "@tanstack/react-router";
import { ThemeToggle } from "@/components/layout/theme-toggle";

export const PREVIEW_STATE_OPTION =
  "shrink-0 rounded-md px-2 py-1 text-ink-muted text-xs hover:text-ink aria-[current=page]:bg-selected aria-[current=page]:text-ink";

type PreviewStateRoute =
  | "/dev/agents"
  | "/dev/ambient"
  | "/dev/consent"
  | "/dev/drafts"
  | "/dev/mail"
  | "/dev/share";

export function PreviewStateNav<State extends string>({
  current,
  options,
  to,
}: {
  readonly current: State;
  readonly options: readonly State[];
  readonly to: PreviewStateRoute;
}) {
  return (
    <nav
      aria-label="Preview states"
      className="fixed right-4 bottom-4 z-50 flex max-w-[calc(100vw-2rem)] items-center gap-1 overflow-x-auto rounded-lg bg-raised p-1 shadow-menu"
    >
      {options.map((option) => (
        <Link
          aria-current={option === current ? "page" : undefined}
          className={PREVIEW_STATE_OPTION}
          from={to}
          key={option}
          search={(prev) => ({ ...prev, state: option })}
          to={to}
        >
          {option}
        </Link>
      ))}
      <ThemeToggle />
    </nav>
  );
}
