import type { Member } from "@avazal/schema/chat/chat";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { MENU_ICON } from "@avazal/ui/lib/popup";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { isAppMember } from "@/chat/workspace/app-profile";
import { CopyIcon, DotsIcon } from "@/components/chat/chat-icons";
import { copyWithNotice } from "@/components/chat/feedback/chat-toasts";

export function ProfileMoreMenu({ member }: { readonly member: Member }) {
  const subject = isAppMember(member) ? "App" : "Member";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="More profile actions"
        className={cn(
          buttonVariants({ size: "compact-lg", variant: "hairline-chip" }),
          "w-7.5 flex-none px-0"
        )}
      >
        <DotsIcon className="size-3.25 text-icon" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-57.5">
        <DropdownMenuItem
          onClick={() =>
            copyWithNotice(
              `copy-id:${member.externalId}`,
              `${subject} ID copied`,
              member.externalId
            )
          }
        >
          <CopyIcon className={MENU_ICON} />
          Copy {subject.toLowerCase()} ID
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() =>
            copyWithNotice(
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
