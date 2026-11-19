import type { ChatProviderId } from "@avazal/schema/chat/ids";
import { presenceLook } from "@/chat/realtime/realtime-model";
import { isPaused } from "@/chat/view/dnd-durations";
import { RailPlus } from "@/components/chat/rail/rail-plus";
import { RailPresence } from "@/components/chat/rail/rail-presence";
import { RailSignedInMenu } from "@/components/chat/rail/rail-signed-in-menu";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { AccountMenu } from "@/components/chat/status/account-menu";
import { useMyProfile } from "@/components/chat/status/use-my-profile";
import { MailUiProvider } from "@/components/mail/shell/mail-ui-provider";
import type { SidebarUserInfo } from "@/components/shell/account/account-menu-items";
import { AppRail } from "@/components/shell/rail/app-rail";
import { RailAvatar } from "@/components/shell/rail/rail-avatar";
import type { RailTile, RailUnread } from "@/components/shell/rail/rail-spaces";

export function ChatRail({
  active,
  loading,
  now,
  provider,
  unread,
  user,
}: {
  readonly active: RailTile;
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
          <RailSignedInMenu user={user} />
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
      active={active}
      now={now}
      plus={
        <RailPlus
          connectable={connectable.includes(provider)}
          loading={loading}
          provider={provider}
          workspaceId={workspaceId}
        />
      }
      unread={unread}
    />
  );
}
