import { Logo } from "@avazal/ui/components/brand/logo";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import type { ReactNode } from "react";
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
  RAIL_TILES,
  type RailTile,
  type RailUnread,
  tileAttention,
} from "@/components/shell/rail/rail-spaces";
import { RailTooltip } from "@/components/shell/rail/rail-tooltip";
import { useCommandHeld } from "@/lib/input/use-command-held";
import { useToggleTheme } from "@/lib/use-toggle-theme";
import {
  appShown,
  useWorkspaceFeatures,
} from "@/workspace-features/use-workspace-features";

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
  const commandHeld = useCommandHeld();
  const spaceSearch = useSpaceSearch();
  const features = useWorkspaceFeatures();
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
        <Logo className="size-4.5 text-ink" />
      </span>
      <div className="flex flex-col gap-1.5 pt-1.5">
        {RAIL_TILES.map((space, index) =>
          appShown(features, space.id) ? (
            <RailLink
              active={active === space.id}
              hint={index + 1}
              key={space.id}
              label={space.label}
              search={spaceSearch(space.id)}
              showHint={commandHeld}
              to={space.to}
              unread={tileAttention(unread, space.id)}
            >
              {icons[space.id]}
            </RailLink>
          ) : null
        )}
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
