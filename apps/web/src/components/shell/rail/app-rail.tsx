import type { ChatProviderId } from "@avazal/schema/chat/ids";
import { Logo } from "@avazal/ui/components/brand/logo";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import { cn } from "@avazal/ui/lib/utils";
import { FileTextIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { useSpaceSearch } from "@/chat/view/use-chat-home";
import {
  RailCalendarIcon,
  RailMailIcon,
  RailMoonIcon,
} from "@/components/chat/rail/rail-icons";
import { ProviderMark } from "@/components/chat/sources/provider-mark";
import { AgentsIcon } from "@/components/icons/agents-icon";
import { RailLink } from "@/components/shell/rail/rail-link";
import {
  NO_ATTENTION,
  RAIL_SPACES,
  type RailSpace,
  type RailUnread,
} from "@/components/shell/rail/rail-spaces";
import { RailTooltip } from "@/components/shell/rail/rail-tooltip";
import { useCommandHeld } from "@/lib/input/use-command-held";
import { useToggleTheme } from "@/lib/use-toggle-theme";

export function AppRail({
  account,
  active,
  now,
  plus,
  provider,
  unread = {},
}: {
  readonly account: ReactNode;
  readonly active: RailSpace | null;
  readonly now: Date;
  readonly plus: ReactNode;
  readonly provider: ChatProviderId;
  readonly unread?: RailUnread;
}) {
  const { toggle } = useToggleTheme();
  const commandHeld = useCommandHeld();
  const spaceSearch = useSpaceSearch();
  const icons: Readonly<Record<RailSpace, ReactNode>> = {
    chat: <ProviderMark provider={provider} />,
    calendar: <RailCalendarIcon day={now.getDate()} />,
    mail: <RailMailIcon />,
    files: <FileTextIcon className="size-4.5" />,
    agents: <AgentsIcon />,
  };
  return (
    <nav
      aria-label="Apps"
      className="titlebar flex h-full w-12 shrink-0 flex-col items-center gap-1.5 pt-2 pb-3"
    >
      <span className="flex size-9 items-center justify-center">
        <Logo className="size-4.5 text-ink" />
      </span>
      <div className="flex flex-col gap-1 pt-1.5">
        {RAIL_SPACES.map((space, index) => (
          <RailLink
            active={active === space.id}
            hint={index + 1}
            key={space.id}
            label={space.label}
            search={spaceSearch(space.id)}
            showHint={commandHeld}
            to={space.to}
            unread={unread[space.id] ?? NO_ATTENTION}
          >
            {icons[space.id]}
          </RailLink>
        ))}
      </div>
      <div className="mt-auto flex flex-col items-center gap-2">
        {plus}
        <RailTooltip
          content="Toggle theme"
          trigger={
            <button
              aria-label="Toggle theme"
              className={cn(
                "flex size-8.5 items-center justify-center rounded-md text-ink-faint outline-none transition-colors hover:text-ink-secondary",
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
