import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { FOCUS_RING } from "@avazal/ui/lib/focus";
import { cn } from "@avazal/ui/lib/utils";
import { useNavigate } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { preferencesSearch } from "@/chat/chat-view";
import {
  useChatDirectory,
  useServiceLabel,
} from "@/components/chat/chat-context";
import { EditProfileDialog } from "@/components/chat/profile/edit-profile-dialog";
import { ActiveRow } from "@/components/chat/status/active-row";
import { isPaused } from "@/components/chat/status/dnd-durations";
import { PauseMenu } from "@/components/chat/status/pause-menu";
import { StatusDialog } from "@/components/chat/status/status-dialog";
import { StatusField } from "@/components/chat/status/status-field";
import { useMyProfile } from "@/components/chat/status/use-my-profile";
import { useStatusActions } from "@/components/chat/status/use-status-actions";
import { SendTimeDialog } from "@/components/mail/send-time-dialog";
import { AccountMenuHeader } from "@/components/shell/account-menu-header";
import {
  AccountBellIcon,
  AccountPersonIcon,
} from "@/components/shell/account-menu-icons";
import {
  AccountMenuItems,
  type SidebarUserInfo,
} from "@/components/shell/account-menu-items";
import { browserTimeZone } from "@/lib/browser-time-zone";

type AccountDialog = "status" | "edit" | "pause" | null;

export function AccountMenu({
  trigger,
  user,
}: {
  readonly trigger: ReactNode;
  readonly user: SidebarUserInfo | null;
}) {
  const navigate = useNavigate();
  const { now, workspaceName } = useChatDirectory();
  const provider = useServiceLabel();
  const profile = useMyProfile().data ?? null;
  const actions = useStatusActions();
  const [dialog, setDialog] = useState<AccountDialog>(null);
  if (profile === null) {
    return trigger;
  }
  const { member, presence } = profile;
  const away = presence?.state === "away";
  const paused = isPaused(presence?.dndUntil, now);
  const status = member.status?.text ? member.status : null;
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label="Account and status"
          className={cn("rounded-md outline-none", FOCUS_RING)}
        >
          {trigger}
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="w-70"
          side="right"
          sideOffset={8}
        >
          <AccountMenuHeader
            detail={workspaceName}
            email={user?.email ?? member.externalId}
            image={member.avatarUrl ?? null}
            name={member.name}
          />
          <StatusField
            onClear={() => actions.status.mutate(null)}
            onEdit={() => setDialog("status")}
            status={status}
          />
          <DropdownMenuSeparator />
          <ActiveRow
            away={away}
            onChange={(next) => actions.presence.mutate(next)}
            provider={provider}
          />
          <PauseMenu
            onCustom={() => setDialog("pause")}
            onPause={(until) => actions.dnd.mutate(until)}
            paused={paused ? (presence?.dndUntil ?? null) : null}
          />
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => setDialog("edit")}>
            <AccountPersonIcon />
            Edit profile
          </DropdownMenuItem>
          <AccountMenuItems
            shortcuts={
              <DropdownMenuItem
                onClick={() => {
                  navigate({
                    to: ".",
                    search: preferencesSearch("notifications"),
                  }).catch(() => undefined);
                }}
              >
                <AccountBellIcon />
                Notifications
              </DropdownMenuItem>
            }
            user={user}
          />
        </DropdownMenuContent>
      </DropdownMenu>
      <SendTimeDialog
        onClose={() => setDialog(null)}
        onPick={(until) => {
          setDialog(null);
          actions.dnd.mutate(until);
        }}
        open={dialog === "pause"}
        timeZone={browserTimeZone()}
      />
      <StatusDialog
        onClose={() => setDialog(null)}
        open={dialog === "status"}
        status={member.status}
      />
      {dialog === "edit" ? (
        <EditProfileDialog member={member} onClose={() => setDialog(null)} />
      ) : null}
    </>
  );
}
