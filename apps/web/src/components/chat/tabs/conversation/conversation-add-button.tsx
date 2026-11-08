import type { ConversationId } from "@avazal/schema/chat/ids";
import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { PlusIcon } from "@phosphor-icons/react";
import { useOpenLink } from "@/chat/connect/provider-links";
import { setSurfacesUi } from "@/chat/surfaces/surfaces-ui";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { AddBookmarkButton } from "@/components/chat/tabs/bookmarks/add-bookmark-button";

export function ConversationAddButton({ to }: { readonly to: ConversationId }) {
  const linkOut = useChatDirectory().capabilities?.linkOut;
  const open = useOpenLink();
  if (!linkOut) {
    return <AddBookmarkButton />;
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <IconButton aria-label="Add to channel" size="md" variant="quiet" />
        }
      >
        <PlusIcon aria-hidden="true" weight="bold" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuGroup>
          <DropdownMenuItem
            onClick={() => setSurfacesUi({ bookmarkDialog: { kind: "add" } })}
          >
            Add a bookmark
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => open(to)}>
            Add a tab in {linkOut.label}
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
