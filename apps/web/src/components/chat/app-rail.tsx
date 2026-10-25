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
import { AccountMenu } from "@/components/chat/status/account-menu";
import { ContactAvatar } from "@/components/mail/contact-avatar";
import type { SidebarUserInfo } from "@/components/mail/sidebar-user";
import { useToggleTheme } from "@/lib/use-toggle-theme";

const RAIL_ITEM =
  "flex size-8.5 items-center justify-center rounded-md text-ink-faint outline-none transition-colors hover:text-ink-secondary focus-visible:ring-2 focus-visible:ring-ring/30";

function RailLink({
  active = false,
  children,
  label,
  to,
}: {
  readonly active?: boolean;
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
  now,
  provider,
  user,
}: {
  readonly now: Date;
  readonly provider: ChatProviderId;
  readonly user: SidebarUserInfo | null;
}) {
  const { toggle } = useToggleTheme();
  return (
    <nav
      aria-label="Apps"
      className="titlebar flex h-full w-12 shrink-0 flex-col items-center gap-1.5 desktop:pt-9 pt-2"
    >
      <span className="flex size-9 items-center justify-center">
        <Logo className="size-4.5 text-ink" />
      </span>
      <div className="flex flex-col gap-1 pt-1.5">
        <RailLink active label="Chat" to="/chat">
          <ProviderMark provider={provider} />
        </RailLink>
        <RailLink label="Calendar" to="/calendar">
          <RailCalendarIcon day={now.getDate()} />
        </RailLink>
        <RailLink label="Email" to="/">
          <RailMailIcon />
        </RailLink>
      </div>
      <div className="mt-auto flex flex-col items-center gap-2 pb-3">
        <button
          aria-label="Toggle theme"
          className="flex size-7 items-center justify-center rounded-full text-ink-faint outline-none hover:text-ink-secondary focus-visible:ring-2 focus-visible:ring-ring/30"
          onClick={toggle}
          type="button"
        >
          <RailMoonIcon />
        </button>
        <AccountMenu
          trigger={
            user === null ? (
              <span className="flex size-7.5 rounded-item bg-avatar-gray" />
            ) : (
              <ContactAvatar
                className="size-7.5 rounded-item"
                email={user.email}
                image={user.image}
                name={user.name}
                owner
                size="user"
              />
            )
          }
        />
      </div>
    </nav>
  );
}
