import { Badge } from "@avazal/ui/components/badge/badge";
import { Kbd } from "@avazal/ui/components/kbd";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import type {
  RailAttention,
  RailPath,
} from "@/components/shell/rail/rail-spaces";
import { RailTooltip } from "@/components/shell/rail/rail-tooltip";
import { desktop } from "@/lib/desktop/desktop";
import { PRESS_NAVIGATE } from "@/lib/input/press-navigation";

const RAIL_TILE = `relative flex size-8.5 items-center justify-center rounded-md text-ink-faint outline-none transition-colors hover:bg-alpha-4 hover:text-ink-secondary ${FOCUS_RING}`;

const MAX_SHOWN = 99;

const ACTIVE_TILE =
  "bg-tab-active text-ink shadow-tab hover:bg-tab-active hover:text-ink";

export function RailLink({
  active,
  children,
  hint,
  label,
  search,
  showHint,
  to,
  unread,
}: {
  readonly active: boolean;
  readonly children: ReactNode;
  readonly hint: number;
  readonly label: string;
  readonly search?: object;
  readonly showHint: boolean;
  readonly to: RailPath;
  readonly unread: RailAttention;
}) {
  const shortcut = `⌘${hint}`;
  return (
    <RailTooltip
      content={
        <>
          {label}
          {unread.count > 0 ? (
            <span className="font-normal text-ink-muted">
              {unread.count} for you
            </span>
          ) : null}
          {desktop === null ? null : <Kbd>{shortcut}</Kbd>}
        </>
      }
      trigger={
        <Link
          {...PRESS_NAVIGATE}
          aria-current={active ? "page" : undefined}
          aria-keyshortcuts={desktop === null ? undefined : `Meta+${hint}`}
          aria-label={
            unread.count > 0 ? `${label}, ${unread.count} for you` : label
          }
          className={cn(RAIL_TILE, active && ACTIVE_TILE)}
          preload="viewport"
          search={search}
          to={to}
        >
          <span
            className={cn(
              "flex items-center justify-center transition-opacity duration-150",
              showHint && "opacity-0"
            )}
          >
            {children}
            {unread.count === 0 && unread.unread && !active ? (
              <Badge
                className="absolute top-0.75 right-0.75"
                variant="ringed-dot"
              />
            ) : null}
          </span>
          {unread.count > 0 ? (
            <Badge
              className="absolute -top-1 -right-1 starting:scale-60 starting:opacity-0 ring-2 ring-background transition-[scale,opacity] duration-150 ease-out motion-reduce:starting:scale-100"
              variant="count"
            >
              {unread.count > MAX_SHOWN ? `${MAX_SHOWN}+` : unread.count}
            </Badge>
          ) : null}
          <span
            aria-hidden
            className={cn(
              "absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-150",
              showHint && "opacity-100"
            )}
          >
            <Kbd>{shortcut}</Kbd>
          </span>
        </Link>
      }
    />
  );
}
