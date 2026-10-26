import type { ChatProviderId, ChatWorkspaceId } from "@avazal/schema/chat-ids";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import { PROVIDER_LABEL } from "@/chat/provider-display";
import { presenceLook } from "@/chat/realtime-model";
import { useChatDirectory } from "@/components/chat/chat-context";
import { PresenceDot } from "@/components/chat/presence-dot";
import { AccountMenu } from "@/components/chat/status/account-menu";
import { useMyProfile } from "@/components/chat/status/use-my-profile";
import { FLOATING_MENU } from "@/components/mail/floating-menu";
import { MailUiProvider } from "@/components/mail/mail-ui-provider";
import {
  AccountMenuHeader,
  AccountMenuItems,
  type SidebarUserInfo,
} from "@/components/shell/account-menu-items";
import { AppRail, RailPlusButton } from "@/components/shell/app-rail";
import { RailAvatar } from "@/components/shell/rail-avatar";
import { startChatConnect } from "@/errors/show-error-toast";

function SignedInMenu({ user }: { readonly user: SidebarUserInfo | null }) {
  return (
    <MailUiProvider>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label="Account"
          className="rounded-item outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
        >
          <RailAvatar user={user} />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className={cn("w-60", FLOATING_MENU)}
          side="right"
          sideOffset={8}
        >
          <AccountMenuHeader user={user} />
          <AccountMenuItems user={user} />
        </DropdownMenuContent>
      </DropdownMenu>
    </MailUiProvider>
  );
}

export function ChatRail({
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
                <RailAvatar
                  badge={
                    look === null ? null : (
                      <PresenceDot
                        className="absolute -right-0.5 -bottom-0.5 size-2 rounded-full outline-2 outline-background"
                        dot={look.dot}
                      />
                    )
                  }
                  user={user}
                />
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
    />
  );
}

function RailPlus({
  connectable,
  loading,
  provider,
  workspaceId,
}: {
  readonly connectable: boolean;
  readonly loading: boolean;
  readonly provider: ChatProviderId;
  readonly workspaceId: ChatWorkspaceId | null;
}) {
  if (!connectable) {
    return null;
  }
  if (workspaceId === null) {
    return <span aria-hidden className={cn("size-7", !loading && "hidden")} />;
  }
  return (
    <RailPlusButton
      label={`Connect another ${PROVIDER_LABEL[provider]} workspace`}
      onClick={() => startChatConnect(provider)}
    />
  );
}
