import type { ChatProviderId } from "@avazal/schema/chat-ids";
import { Logo } from "@avazal/ui/components/logo";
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
import { useToggleTheme } from "@/lib/use-toggle-theme";

export type RailSpace = "chat" | "calendar" | "mail";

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
  label,
  to,
}: {
  readonly active: boolean;
  readonly children: ReactNode;
  readonly label: string;
  readonly to: "/" | "/calendar" | "/chat";
}) {
  return (
    <Link
      aria-current={active ? "page" : undefined}
      aria-label={label}
      className={cn(
        RAIL_ITEM,
        active &&
          "bg-tab-active text-ink shadow-panel ring-1 ring-tab-edge ring-inset hover:text-ink"
      )}
      to={to}
    >
      {children}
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
  return (
    <nav
      aria-label="Apps"
      className="titlebar flex h-full w-12 shrink-0 flex-col items-center gap-1.5 pt-2"
    >
      <span className="flex size-9 items-center justify-center">
        <Logo className="size-4.5 text-ink" />
      </span>
      <div className="flex flex-col gap-1 pt-1.5">
        <RailLink active={active === "chat"} label="Chat" to="/chat">
          <ProviderMark provider={provider} />
        </RailLink>
        <RailLink
          active={active === "calendar"}
          label="Calendar"
          to="/calendar"
        >
          <RailCalendarIcon day={now.getDate()} />
        </RailLink>
        <RailLink active={active === "mail"} label="Email" to="/">
          <RailMailIcon />
        </RailLink>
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
