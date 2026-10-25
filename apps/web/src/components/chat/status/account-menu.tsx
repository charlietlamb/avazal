import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import { useNavigate } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import { preferencesSearch } from "@/chat/chat-view";
import { shortcodeText } from "@/chat/emoji";
import { useChatDirectory } from "@/components/chat/chat-context";
import { EditProfileDialog } from "@/components/chat/profile/edit-profile-dialog";
import { MemberPhoto } from "@/components/chat/profile/member-photo";
import {
  FieldIcon,
  MoonIcon,
  PersonIcon,
  SmileIcon,
} from "@/components/chat/profile/profile-icons";
import { isPaused } from "@/components/chat/status/dnd-durations";
import { PauseMenu } from "@/components/chat/status/pause-menu";
import { StatusDialog } from "@/components/chat/status/status-dialog";
import { useMyProfile } from "@/components/chat/status/use-my-profile";
import { useStatusActions } from "@/components/chat/status/use-status-actions";
import {
  FLOATING_MENU,
  MENU_ICON,
  MENU_ITEM,
  MENU_SEPARATOR,
} from "@/components/mail/floating-menu";
import {
  AccountMenuItems,
  type SidebarUserInfo,
} from "@/components/shell/account-menu-items";

const ROW = cn(MENU_ITEM, "h-7");

type AccountDialog = "status" | "edit" | null;

export function AccountMenu({
  trigger,
  user,
}: {
  readonly trigger: ReactNode;
  readonly user: SidebarUserInfo | null;
}) {
  const { capabilities, now, workspaceName } = useChatDirectory();
  const profile = useMyProfile().data ?? null;
  const actions = useStatusActions();
  const [dialog, setDialog] = useState<AccountDialog>(null);
  const navigate = useNavigate();
  if (profile === null) {
    return trigger;
  }
  const { member, presence } = profile;
  const away = presence?.state === "away";
  const paused = isPaused(presence?.dndUntil, now);
  const status = member.status?.text ? member.status : null;
  const provider = capabilities?.linkOut?.label ?? null;
  const presenceWord = away ? "Away" : "Active";
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label="Account and status"
          className="relative rounded-item outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
        >
          {trigger}
          {paused ? (
            <span className="absolute -right-1 -bottom-1 flex size-4 items-center justify-center rounded-lg bg-background">
              <span className="flex size-3 items-center justify-center rounded-md bg-ink-ghost font-bold text-badge text-ink-secondary">
                z
              </span>
            </span>
          ) : null}
        </DropdownMenuTrigger>
        <DropdownMenuContent className={cn("w-70", FLOATING_MENU)} side="right">
          <div className="flex items-center gap-2.5 p-2">
            <MemberPhoto
              className="size-8 rounded-control text-sm"
              member={member}
            />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="truncate font-semibold text-ink text-label leading-4">
                {member.name}
              </span>
              <span className="flex items-center gap-1.5 text-2xs text-ink-muted leading-3.5">
                <span
                  className={cn(
                    "size-1.5 rounded-xs",
                    away ? "bg-ink-ghost" : "bg-success"
                  )}
                />
                {workspaceName === null
                  ? presenceWord
                  : `${presenceWord} · ${workspaceName}`}
              </span>
            </span>
          </div>
          <DropdownMenuItem
            className={cn(
              MENU_ITEM,
              "font-normal ring-1 ring-ring-line ring-inset"
            )}
            onClick={() => setDialog("status")}
          >
            {status === null ? (
              <SmileIcon className={MENU_ICON} />
            ) : (
              <span className="flex w-3.5 justify-center">
                {shortcodeText(status.emoji ?? "")}
              </span>
            )}
            <span
              className={cn(
                "flex-1 truncate",
                status === null ? "text-ink-subtle" : "text-ink"
              )}
            >
              {status?.text ?? "Update your status"}
            </span>
          </DropdownMenuItem>
          <DropdownMenuSeparator className={cn(MENU_SEPARATOR, "my-1")} />
          <PauseMenu
            onPause={(until) => actions.dnd.mutate(until)}
            paused={paused ? (presence?.dndUntil ?? null) : null}
          />
          <DropdownMenuItem
            className={ROW}
            onClick={() => actions.presence.mutate(!away)}
          >
            <MoonIcon className={MENU_ICON} />
            {away ? "Set yourself active" : "Set yourself away"}
          </DropdownMenuItem>
          {away || provider === null ? null : (
            <p className="pr-2 pb-1.5 pl-7.5 text-2xs text-ink-subtle leading-3.5">
              {provider} sets you active again when you use {provider}. Avazal
              can't.
            </p>
          )}
          <DropdownMenuSeparator className={cn(MENU_SEPARATOR, "my-1")} />
          <DropdownMenuItem className={ROW} onClick={() => setDialog("edit")}>
            <PersonIcon className={MENU_ICON} />
            Edit profile
          </DropdownMenuItem>
          <DropdownMenuItem
            className={ROW}
            onClick={() => {
              navigate({
                to: ".",
                search: preferencesSearch("notifications"),
              }).catch(() => undefined);
            }}
          >
            <FieldIcon className={MENU_ICON} />
            Preferences
          </DropdownMenuItem>
          <DropdownMenuSeparator className={cn(MENU_SEPARATOR, "my-1")} />
          <AccountMenuItems user={user} />
        </DropdownMenuContent>
      </DropdownMenu>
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
