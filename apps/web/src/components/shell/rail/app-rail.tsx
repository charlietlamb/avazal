import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { useMetaKeyLabel } from "@avazal/ui/hooks/keyboard/use-meta-key-label";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { useRouter } from "@tanstack/react-router";
import { type ReactNode, useEffect } from "react";
import { useSpaceSearch } from "@/chat/view/use-chat-home";
import {
  RailAgentsIcon,
  RailBellIcon,
  RailCalendarIcon,
  RailFileIcon,
  RailHomeIcon,
  RailMailIcon,
  RailMoonIcon,
} from "@/components/chat/rail/rail-icons";
import { RailLink } from "@/components/shell/rail/rail-link";
import {
  type RailTile,
  type RailUnread,
  shownTiles,
  spaceShortcutOf,
  tileAttention,
} from "@/components/shell/rail/rail-spaces";
import { RailTooltip } from "@/components/shell/rail/rail-tooltip";
import { RailWorkspaceMenu } from "@/components/shell/rail/rail-workspace-menu";
import { hintOf } from "@/keyboard/keyboard-store";
import { useToggleTheme } from "@/lib/use-toggle-theme";
import { whenIdle } from "@/lib/when-idle";
import { DEFAULT_SETTINGS_PATH } from "@/settings/settings-sections";
import { useFeatureLayout } from "@/workspace-features/use-workspace-features";

export function AppRail({
  account,
  active,
  now,
  plus,
  unread = {},
}: {
  readonly account: ReactNode;
  readonly active: RailTile | null;
  readonly now: Date;
  readonly plus: ReactNode;
  readonly unread?: RailUnread;
}) {
  const { toggle } = useToggleTheme();
  const mod = useMetaKeyLabel();
  const spaceSearch = useSpaceSearch();
  const { features, loading } = useFeatureLayout();
  const router = useRouter();
  useEffect(
    () =>
      loading
        ? undefined
        : whenIdle(() => {
            for (const { to } of shownTiles(features)) {
              router.preloadRoute({ to }).catch(() => undefined);
            }
            for (const route of [
              router.routesById["/_authed/settings"],
              router.routesByPath[DEFAULT_SETTINGS_PATH],
            ]) {
              router.loadRouteChunk(route)?.catch(() => undefined);
            }
          }),
    [features, loading, router]
  );
  const icons: Readonly<Record<RailTile, ReactNode>> = {
    chat: <RailHomeIcon filled={active === "chat"} />,
    notifications: <RailBellIcon filled={active === "notifications"} />,
    mail: <RailMailIcon />,
    calendar: <RailCalendarIcon day={now.getDate()} />,
    files: <RailFileIcon />,
    agents: <RailAgentsIcon />,
  };
  return (
    <nav
      aria-label="Apps"
      className="titlebar flex h-full w-12 shrink-0 flex-col items-center gap-1.5 pt-2 pb-3"
    >
      <span className="flex size-9 items-center justify-center">
        <RailWorkspaceMenu />
      </span>
      <div className="flex flex-col gap-1.5 pt-1.5">
        <SkeletonScope key={String(loading)} loading={loading}>
          {shownTiles(features).map((space) => (
            <RailLink
              active={active === space.id}
              key={space.id}
              label={space.label}
              search={spaceSearch(space.id)}
              shortcut={hintOf(spaceShortcutOf(space.id), mod)}
              to={space.to}
              unread={tileAttention(unread, space.id)}
            >
              {icons[space.id]}
            </RailLink>
          ))}
        </SkeletonScope>
      </div>
      <div className="mt-auto flex flex-col items-center gap-2">
        {plus}
        <RailTooltip
          content="Toggle theme"
          trigger={
            <button
              aria-label="Toggle theme"
              className={cn(
                "flex size-8 items-center justify-center rounded-control text-ink-faint outline-none transition-colors hover:text-ink-secondary",
                FOCUS_RING
              )}
              onClick={toggle}
              type="button"
            >
              <RailMoonIcon />
            </button>
          }
        />
        {account}
      </div>
    </nav>
  );
}
