import type { Bookmark } from "@avazal/schema/chat-surfaces";
import {
  ContextMenu,
  ContextMenuTrigger,
} from "@avazal/ui/components/context-menu";
import {
  DropdownMenuContent,
  DropdownMenuSeparator,
} from "@avazal/ui/components/dropdown-menu";
import { setSurfacesUi } from "@/chat/surfaces-ui";
import { ChannelMenuItem } from "@/components/chat/channels/channel-menu-item";
import { PencilIcon, TrashIcon } from "@/components/chat/chat-icons";
import { BookmarkLinkIcon } from "@/components/chat/surfaces/surface-icons";
import { BOOKMARK_CHIP } from "@/components/chat/tabs/bookmark-chip";

export function BookmarkLink({
  bookmark,
  editable,
  onRemove,
}: {
  readonly bookmark: Bookmark;
  readonly editable: boolean;
  readonly onRemove: () => void;
}) {
  const link = (
    <a
      className={BOOKMARK_CHIP}
      href={bookmark.url ?? undefined}
      rel="noreferrer"
      target="_blank"
      title={bookmark.url ?? undefined}
    >
      <BookmarkLinkIcon />
      <span className="truncate">{bookmark.title}</span>
    </a>
  );
  if (!editable) {
    return link;
  }
  return (
    <ContextMenu>
      <ContextMenuTrigger className="contents">{link}</ContextMenuTrigger>
      <DropdownMenuContent className="w-48">
        <ChannelMenuItem
          icon={<PencilIcon />}
          label="Edit bookmark"
          onClick={() =>
            setSurfacesUi({ bookmarkDialog: { kind: "edit", bookmark } })
          }
        />
        <DropdownMenuSeparator />
        <ChannelMenuItem
          danger
          icon={<TrashIcon />}
          label="Remove"
          onClick={onRemove}
        />
      </DropdownMenuContent>
    </ContextMenu>
  );
}
