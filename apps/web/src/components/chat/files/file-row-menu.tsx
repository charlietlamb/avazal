import type { FileEntry } from "@avazal/schema/chat-surfaces";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { iconButtonVariants } from "@avazal/ui/lib/icon-button-variants";
import { useNavigate } from "@tanstack/react-router";
import { patchChatSearch } from "@/chat/chat-view";
import { fileTitle } from "@/chat/file-kinds";
import { setSurfacesUi } from "@/chat/surfaces-ui";
import { DotsIcon } from "@/components/chat/chat-icons";

export function FileRowMenu({ entry }: { readonly entry: FileEntry }) {
  const navigate = useNavigate();
  const conversationId = entry.conversationId;
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        aria-label={`More actions for ${fileTitle(entry.file)}`}
        className={iconButtonVariants({ size: "sm", variant: "secondary" })}
      >
        <DotsIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuItem
          onClick={() => setSurfacesUi({ selectedFile: entry.file.id })}
        >
          Preview
        </DropdownMenuItem>
        {conversationId === null ? null : (
          <DropdownMenuItem
            onClick={() =>
              navigate({
                to: ".",
                search: patchChatSearch({
                  kind: "conversation",
                  conversationId,
                  threadId: null,
                }),
              }).catch(() => undefined)
            }
          >
            Go to message
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
