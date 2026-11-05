import type { ChatProviderId } from "@avazal/schema/chat-ids";
import { presenceLook } from "@/chat/realtime-model";
import { useChatDirectory } from "@/components/chat/chat-context";
import { RailPlus } from "@/components/chat/rail-plus";
import { RailPresence } from "@/components/chat/rail-presence";
import { SignedInMenu } from "@/components/chat/rail-signed-in-menu";
import { AccountMenu } from "@/components/chat/status/account-menu";
import { isPaused } from "@/components/chat/status/dnd-durations";
import { useMyProfile } from "@/components/chat/status/use-my-profile";
import { MailUiProvider } from "@/components/mail/mail-ui-provider";
import type { SidebarUserInfo } from "@/components/shell/account-menu-items";
import { AppRail } from "@/components/shell/app-rail";
import { RailAvatar } from "@/components/shell/rail-avatar";
import type { RailUnread } from "@/components/shell/rail-spaces";

export function ChatRail({
  loading,
  now,
  provider,
  unread,
  user,
}: {
  readonly loading: boolean;
  readonly now: Date;
  readonly provider: ChatProviderId;
  readonly unread: RailUnread;
  readonly user: SidebarUserInfo | null;
}) {
  const profile = useMyProfile().data ?? null;
  const look = presenceLook(profile?.presence ?? null, now);
  const { connectable, workspaceId } = useChatDirectory();
  return (
    <AppRail
      account={
        profile === null ? (
          <SignedInMenu user={user} />
        ) : (
          <MailUiProvider>
            <AccountMenu
              trigger={
                <RailAvatar user={user}>
                  {look === null ? null : (
                    <RailPresence
                      away={look.dot === "away"}
                      paused={isPaused(profile.presence?.dndUntil, now)}
                    />
                  )}
                </RailAvatar>
              }
              user={user}
            />
          </MailUiProvider>
        )
      }
      active="chat"
      now={now}
      plus={
        <RailPlus
          connectable={connectable.includes(provider)}
          loading={loading}
          provider={provider}
          workspaceId={workspaceId}
        />
      }
      provider={provider}
      unread={unread}
    />
  );
}
