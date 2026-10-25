import type { ReactNode } from "react";
import { BellIcon, DotsIcon } from "@/components/chat/chat-icons";

const ICON_BUTTON =
  "flex size-5 shrink-0 items-center justify-center rounded-tile text-ink-faint outline-none hover:bg-alpha-4 focus-visible:ring-2 focus-visible:ring-ring/30 [&_svg]:size-3";

export function HeaderBar({
  children,
  end,
}: {
  readonly children: ReactNode;
  readonly end?: ReactNode;
}) {
  return (
    <header className="flex h-8 shrink-0 items-center gap-0.5 border-border border-b pr-3 pl-6">
      {children}
      {end}
      <button aria-label="Notifications" className={ICON_BUTTON} type="button">
        <BellIcon />
      </button>
      <button aria-label="More" className={ICON_BUTTON} type="button">
        <DotsIcon />
      </button>
    </header>
  );
}

export function HeaderNote({ children }: { readonly children: ReactNode }) {
  return (
    <span className="min-w-0 flex-1 truncate pl-1.5 text-2xs text-ink-subtle leading-3.5">
      {children}
    </span>
  );
}
