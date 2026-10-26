import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { preferencesSearch } from "@/chat/chat-view";
import type { LinkTarget } from "@/chat/provider-links";
import { BellIcon, DotsIcon } from "@/components/chat/chat-icons";
import { ChatSourceMark } from "@/components/chat/chat-source-mark";

export const HEADER_ICON_BUTTON =
  "flex size-5 shrink-0 items-center justify-center rounded-tile text-ink-faint outline-none hover:bg-alpha-4 focus-visible:ring-2 focus-visible:ring-ring/30 [&_svg]:size-3";

export interface HeaderSource {
  readonly name: string | null;
  readonly to: LinkTarget;
}

export const WORKSPACE_SOURCE: HeaderSource = { name: null, to: "workspace" };

export function HeaderBar({
  bell = true,
  children,
  end,
  more,
  source,
}: {
  readonly bell?: boolean;
  readonly children: ReactNode;
  readonly end?: ReactNode;
  readonly more?: ReactNode;
  readonly source: HeaderSource;
}) {
  return (
    <header className="flex h-8 shrink-0 items-center gap-0.5 border-border border-b pr-3 pl-5">
      <ChatSourceMark className="mr-1" name={source.name} to={source.to} />
      {children}
      {end}
      {bell ? (
        <Link
          aria-label="Notifications"
          className={HEADER_ICON_BUTTON}
          search={preferencesSearch("notifications")}
          to="."
        >
          <BellIcon />
        </Link>
      ) : null}
      {more ?? (
        <button aria-label="More" className={HEADER_ICON_BUTTON} type="button">
          <DotsIcon />
        </button>
      )}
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
