import type { ChatProviderId } from "@avazal/schema/chat-ids";
import { Logo } from "@avazal/ui/components/logo";
import { Kbd } from "@avazal/ui/components/ui/kbd";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { ProviderMark } from "@/components/chat/provider-mark";
import {
  RailCalendarIcon,
  RailMailIcon,
  RailMoonIcon,
} from "@/components/chat/rail-icons";
import { PlusIcon } from "@/components/mail/nav-icons";
import {
  RAIL_SPACES,
  type RailPath,
  type RailSpace,
} from "@/components/shell/rail-spaces";
import { useCommandHeld } from "@/lib/use-command-held";
import { useToggleTheme } from "@/lib/use-toggle-theme";

export type { RailSpace } from "@/components/shell/rail-spaces";

const RAIL_ITEM =
  "flex size-8.5 items-center justify-center rounded-md text-ink-faint outline-none transition-colors hover:text-ink-secondary focus-visible:ring-2 focus-visible:ring-ring/30";

export function RailPlusButton({
  label,
  onClick,
}: {
  readonly label: string;
  readonly onClick: () => void;
}) {
  return (
    <button
      aria-label={label}
      className="flex size-7 items-center justify-center rounded-full bg-chip text-icon outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring/30"
      onClick={onClick}
      type="button"
    >
      <PlusIcon className="size-3.5" />
    </button>
  );
}

function RailLink({
  active,
  children,
  hint,
  label,
  showHint,
  to,
}: {
  readonly active: boolean;
  readonly children: ReactNode;
  readonly hint: number;
  readonly label: string;
  readonly showHint: boolean;
  readonly to: RailPath;
}) {
  return (
    <Link
      aria-current={active ? "page" : undefined}
      aria-keyshortcuts={`Meta+${hint}`}
      aria-label={label}
      className={cn(
        RAIL_ITEM,
        "relative",
        active &&
          "bg-tab-active text-ink shadow-panel ring-1 ring-tab-edge ring-inset hover:text-ink"
      )}
      preload="viewport"
      to={to}
    >
      <span
        className={cn(
          "flex items-center justify-center transition-opacity duration-150",
          showHint && "opacity-0"
        )}
      >
        {children}
      </span>
      <span
        aria-hidden
        className={cn(
          "absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-150",
          showHint && "opacity-100"
        )}
      >
        <Kbd>⌘{hint}</Kbd>
      </span>
    </Link>
  );
}

export function AppRail({
  account,
  active,
  now,
  plus,
  provider,
}: {
  readonly account: ReactNode;
  readonly active: RailSpace | null;
  readonly now: Date;
  readonly plus: ReactNode;
  readonly provider: ChatProviderId;
}) {
  const { toggle } = useToggleTheme();
  const commandHeld = useCommandHeld();
  const icons: Readonly<Record<RailSpace, ReactNode>> = {
    chat: <ProviderMark provider={provider} />,
    calendar: <RailCalendarIcon day={now.getDate()} />,
    mail: <RailMailIcon />,
  };
  return (
    <nav
      aria-label="Apps"
      className="titlebar flex h-full w-12 shrink-0 flex-col items-center gap-1.5 pt-2"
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
            showHint={commandHeld}
            to={space.to}
          >
            {icons[space.id]}
          </RailLink>
        ))}
      </div>
      <div className="mt-auto flex flex-col items-center gap-2 pb-3">
        {plus}
        <button
          aria-label="Toggle theme"
          className="flex size-7 items-center justify-center rounded-full text-ink-faint outline-none hover:text-ink-secondary focus-visible:ring-2 focus-visible:ring-ring/30"
          onClick={toggle}
          type="button"
        >
          <RailMoonIcon />
        </button>
        {account}
      </div>
    </nav>
  );
}
