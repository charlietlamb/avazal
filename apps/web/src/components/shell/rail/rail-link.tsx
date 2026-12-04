import { Kbd } from "@avazal/ui/components/kbd";
import { RailFrame } from "@avazal/ui/components/rail-frame/rail-frame";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import type {
  RailAttention,
  RailPath,
} from "@/components/shell/rail/rail-spaces";
import { badgeCount } from "@/lib/badge-count";
import { PRESS_NAVIGATE } from "@/lib/input/press-navigation";

export function RailLink({
  active,
  children,
  label,
  search,
  shortcut,
  to,
  unread,
}: {
  readonly active: boolean;
  readonly children: ReactNode;
  readonly label: string;
  readonly search?: object;
  readonly shortcut: string | null;
  readonly to: RailPath;
  readonly unread: RailAttention;
}) {
  return (
    <RailFrame.Tooltip
      content={
        <>
          {label}
          {unread.count > 0 ? (
            <span className="font-normal text-ink-muted">
              {unread.count} for you
            </span>
          ) : null}
          {shortcut === null ? null : <Kbd>{shortcut}</Kbd>}
        </>
      }
      trigger={
        <RailFrame.Tile
          active={active}
          aria-label={
            unread.count > 0 ? `${label}, ${unread.count} for you` : label
          }
          render={<Link {...PRESS_NAVIGATE} search={search} to={to} />}
        >
          <span className="flex items-center justify-center">
            {children}
            {unread.count === 0 && unread.unread && !active ? (
              <RailFrame.Dot />
            ) : null}
          </span>
          {unread.count > 0 ? (
            <RailFrame.Count>{badgeCount(unread.count)}</RailFrame.Count>
          ) : null}
        </RailFrame.Tile>
      }
    />
  );
}
