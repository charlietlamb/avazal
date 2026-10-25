import type { Member } from "@avazal/schema/chat";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import { showChatNotice } from "@/chat/chat-toasts";
import { CopyIcon, DotsIcon } from "@/components/chat/chat-icons";
import { PROFILE_BUTTON } from "@/components/chat/profile/profile-actions";
import {
  FLOATING_MENU,
  MENU_ICON,
  MENU_ITEM,
} from "@/components/mail/floating-menu";

const copy = (id: string, label: string, text: string) =>
  navigator.clipboard
    .writeText(text)
    .then(() => showChatNotice(id, label))
    .catch(() => undefined);

export function ProfileMoreMenu({ member }: { readonly member: Member }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="More profile actions"
        className={cn(PROFILE_BUTTON, "w-7.5 flex-none px-0")}
      >
        <DotsIcon className="size-3.25 text-icon" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className={cn("w-57.5", FLOATING_MENU)}>
        <DropdownMenuItem
          className={MENU_ITEM}
          onClick={() =>
            copy(
              `copy-id:${member.externalId}`,
              "Member ID copied",
              member.externalId
            )
          }
        >
          <CopyIcon className={MENU_ICON} />
          Copy member ID
        </DropdownMenuItem>
        <DropdownMenuItem
          className={MENU_ITEM}
          onClick={() =>
            copy(
              `copy-name:${member.externalId}`,
              "Display name copied",
              member.displayName ?? member.name
            )
          }
        >
          <CopyIcon className={MENU_ICON} />
          Copy display name
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
