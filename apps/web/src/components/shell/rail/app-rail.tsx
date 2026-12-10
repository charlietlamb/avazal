import { RailFrame } from "@avazal/ui/components/rail-frame/rail-frame";
import { SkeletonScope } from "@avazal/ui/components/ui/skeleton-scope";
import { useMetaKeyLabel } from "@avazal/ui/hooks/keyboard/use-meta-key-label";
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
import { RailWorkspaceMenu } from "@/components/shell/rail/rail-workspace-menu";
import { hintOf } from "@/keyboard/keyboard-store";
import { useToggleTheme } from "@/lib/use-toggle-theme";
import { whenIdle } from "@/lib/when-idle";
import { useFeatureLayout } from "@/workspace-features/use-workspace-features";

export function AppRail({
  account,
  active,
  now,
  plus,
  unread = {},
  workspaceMenuItems,
}: {
  readonly account: ReactNode;
  readonly active: RailTile | null;
  readonly now: Date;
  readonly plus?: ReactNode;
  readonly unread?: RailUnread;
  readonly workspaceMenuItems?: ReactNode;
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
    <RailFrame aria-label="Apps">
      <RailFrame.Head>
        <RailWorkspaceMenu>{workspaceMenuItems}</RailWorkspaceMenu>
      </RailFrame.Head>
      <RailFrame.Tiles>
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
      </RailFrame.Tiles>
      <RailFrame.Foot>
        {plus}
        <RailFrame.Tooltip
          content="Toggle theme"
          trigger={
            <RailFrame.Button aria-label="Toggle theme" onClick={toggle}>
              <RailMoonIcon />
            </RailFrame.Button>
          }
        />
        {account}
      </RailFrame.Foot>
    </RailFrame>
  );
}
