import type { ChatProviderId } from "@avazal/schema/chat/ids";
import { presenceLook } from "@/chat/realtime/realtime-model";
import { isPaused } from "@/chat/view/dnd-durations";
import { RailConnectWorkspaceItem } from "@/components/chat/rail/rail-connect-workspace-item";
import { RailPresence } from "@/components/chat/rail/rail-presence";
import { RailSignedInMenu } from "@/components/chat/rail/rail-signed-in-menu";
import { AccountMenu } from "@/components/chat/status/account-menu";
import { useMyProfile } from "@/components/chat/status/use-my-profile";
import { MailUiProvider } from "@/components/mail/shell/mail-ui-provider";
import type { SidebarUserInfo } from "@/components/shell/account/account-menu-items";
import { AppRail } from "@/components/shell/rail/app-rail";
import { RailAvatar } from "@/components/shell/rail/rail-avatar";
import type { RailTile, RailUnread } from "@/components/shell/rail/rail-spaces";

export function ChatRail({
  active,
  now,
  provider,
  unread,
  user,
}: {
  readonly active: RailTile;
  readonly now: Date;
  readonly provider: ChatProviderId;
  readonly unread: RailUnread;
  readonly user: SidebarUserInfo | null;
}) {
  const profile = useMyProfile().data ?? null;
  const look = presenceLook(profile?.presence ?? null, now);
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
      unread={unread}
      workspaceMenuItems={<RailConnectWorkspaceItem provider={provider} />}
    />
  );
}
