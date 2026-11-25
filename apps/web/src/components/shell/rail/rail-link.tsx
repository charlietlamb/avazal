import { Badge } from "@avazal/ui/components/badge/badge";
import { Kbd } from "@avazal/ui/components/kbd";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { ENTER_MOTION } from "@avazal/ui/lib/motion";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import type {
  RailAttention,
  RailPath,
} from "@/components/shell/rail/rail-spaces";
import { RailTooltip } from "@/components/shell/rail/rail-tooltip";
import { badgeCount } from "@/lib/badge-count";
import { desktop } from "@/lib/desktop/desktop";
import { PRESS_NAVIGATE } from "@/lib/input/press-navigation";

const RAIL_TILE = `relative flex size-8 items-center justify-center rounded-control text-ink-faint outline-none transition-colors hover:bg-alpha-4 hover:text-ink-secondary ${FOCUS_RING}`;

const ACTIVE_TILE = "bg-alpha-8 text-ink hover:bg-alpha-8 hover:text-ink";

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
              "flex items-center justify-center transition-opacity",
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
              className={cn(
                "absolute -top-0.5 -right-0.5 starting:scale-90 ring-2 ring-background",
                ENTER_MOTION
              )}
              variant="rail-count"
            >
              {badgeCount(unread.count)}
            </Badge>
          ) : null}
          <span
            aria-hidden
            className={cn(
              "absolute inset-0 flex items-center justify-center opacity-0 transition-opacity",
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
