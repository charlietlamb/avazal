import type { Member } from "@avazal/schema/chat";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { buttonVariants } from "@avazal/ui/lib/button-variants";
import { MENU_ICON } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import { showChatNotice } from "@/chat/chat-toasts";
import { CopyIcon, DotsIcon } from "@/components/chat/chat-icons";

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
