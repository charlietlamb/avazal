import type { ChatProviderId } from "@avazal/schema/chat-ids";
import { Logo } from "@avazal/ui/components/logo";
import { cn } from "@avazal/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { connectChat } from "@/chat/connect-chat";
import { PROVIDER_LABEL } from "@/chat/provider-display";
import { presenceLook } from "@/chat/realtime-model";
import { useChatDirectory } from "@/components/chat/chat-context";
import { PresenceDot } from "@/components/chat/presence-dot";
import { ProviderMark } from "@/components/chat/provider-mark";
import {
  RailCalendarIcon,
  RailMailIcon,
  RailMoonIcon,
} from "@/components/chat/rail-icons";
import { AccountMenu } from "@/components/chat/status/account-menu";
import { useMyProfile } from "@/components/chat/status/use-my-profile";
import { ContactAvatar } from "@/components/mail/contact-avatar";
import { PlusIcon } from "@/components/mail/nav-icons";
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
  loading,
  now,
  provider,
  user,
}: {
  readonly loading: boolean;
  readonly now: Date;
  readonly provider: ChatProviderId;
  readonly user: SidebarUserInfo | null;
}) {
  const { toggle } = useToggleTheme();
  const look = presenceLook(useMyProfile().data?.presence ?? null, now);
  const { workspaceId } = useChatDirectory();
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
        {workspaceId === null ? (
          <span aria-hidden className={cn("size-7", !loading && "hidden")} />
        ) : (
          <button
            aria-label={`Connect another ${PROVIDER_LABEL[provider]} workspace`}
            className="flex size-7 items-center justify-center rounded-full bg-chip text-icon outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-ring/30"
            onClick={() => connectChat(provider).catch(() => undefined)}
            type="button"
          >
            <PlusIcon className="size-3.5" />
          </button>
        )}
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
              <span className="relative flex">
                <ContactAvatar
                  className="size-7.5 rounded-item"
                  email={user.email}
                  image={user.image}
                  name={user.name}
                  owner
                  size="user"
                />
                {look === null ? null : (
                  <PresenceDot
                    className="absolute -right-0.5 -bottom-0.5 size-2 rounded-full outline-2 outline-background"
                    dot={look.dot}
                  />
                )}
              </span>
            )
          }
        />
      </div>
    </nav>
  );
}
