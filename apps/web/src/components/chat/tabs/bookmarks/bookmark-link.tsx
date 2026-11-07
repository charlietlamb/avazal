import type { Bookmark } from "@avazal/schema/chat/surfaces";
import {
  ContextMenu,
  ContextMenuTrigger,
} from "@avazal/ui/components/overlays/context-menu";
import {
  DropdownMenuContent,
  DropdownMenuSeparator,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { setSurfacesUi } from "@/chat/surfaces/surfaces-ui";
import { ChannelMenuItem } from "@/components/chat/channels/menus/channel-menu-item";
import { PencilIcon, TrashIcon } from "@/components/chat/chat-icons";
import { CopyLinkMenuItem } from "@/components/chat/message/copy-link-menu-item";
import { LinkContextMenu } from "@/components/chat/message/link-context-menu";
import { runMenuShortcut } from "@/components/chat/shell/run-menu-shortcut";
import { BookmarkLinkIcon } from "@/components/chat/surfaces/surface-icons";
import { BOOKMARK_CHIP } from "@/components/chat/tabs/bookmarks/bookmark-chip";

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
  const { url } = bookmark;
  if (!editable) {
    return url === null ? (
      link
    ) : (
      <LinkContextMenu url={url}>{link}</LinkContextMenu>
    );
  }
  return (
    <ContextMenu>
      <ContextMenuTrigger className="contents">{link}</ContextMenuTrigger>
      <DropdownMenuContent className="w-48" onKeyDown={runMenuShortcut}>
        {url === null ? null : <CopyLinkMenuItem url={url} />}
        <ChannelMenuItem
          hotkey="e"
          icon={<PencilIcon />}
          label="Edit bookmark"
          onClick={() =>
            setSurfacesUi({ bookmarkDialog: { kind: "edit", bookmark } })
          }
          shortcut="E"
        />
        <DropdownMenuSeparator />
        <ChannelMenuItem
          danger
          hotkey="backspace"
          icon={<TrashIcon />}
          label="Remove"
          onClick={onRemove}
          shortcut="⌫"
        />
      </DropdownMenuContent>
    </ContextMenu>
  );
}
