import type { ConversationId } from "@avazal/schema/chat-ids";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { IconButton } from "@avazal/ui/components/icon-button";
import { useOpenLink } from "@/chat/provider-links";
import { setSurfacesUi } from "@/chat/surfaces-ui";
import { useChatDirectory } from "@/components/chat/chat-context";
import { PlusSmallIcon } from "@/components/chat/surfaces/surface-icons";
import { AddBookmarkButton } from "@/components/chat/tabs/add-bookmark-button";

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
        <PlusSmallIcon />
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
