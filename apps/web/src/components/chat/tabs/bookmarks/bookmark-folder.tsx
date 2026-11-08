import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/overlays/dropdown-menu";
import { MENU_HINT } from "@avazal/ui/lib/popup";
import { cn } from "@avazal/ui/lib/utils";
import type { BookmarkNode } from "@/chat/saved/bookmark-cache";
import { setSurfacesUi } from "@/chat/surfaces/surfaces-ui";
import { ChannelMenuItem } from "@/components/chat/channels/menus/channel-menu-item";
import { PencilIcon } from "@/components/chat/chat-icons";
import {
  BookmarkLinkIcon,
  CaretDownIcon,
  FolderIcon,
  PlusSmallIcon,
} from "@/components/chat/surfaces/surface-icons";
import { BOOKMARK_CHIP } from "@/components/chat/tabs/bookmarks/bookmark-chip";

export function BookmarkFolder({
  editable,
  node,
}: {
  readonly editable: boolean;
  readonly node: BookmarkNode;
}) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger className={cn(BOOKMARK_CHIP, "px-1.5")}>
        <FolderIcon />
        <span className="truncate">{node.bookmark.title}</span>
        <CaretDownIcon className="size-2.5" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-75">
        {node.children.length === 0 ? (
          <p className="flex h-7 items-center px-2 text-ink-subtle text-xs">
            This folder is empty
          </p>
        ) : (
          node.children.map((child) => (
            <DropdownMenuItem
              key={child.id}
              render={(props) => (
                <a
                  {...props}
                  href={child.url ?? undefined}
                  rel="noreferrer"
                  target="_blank"
                >
                  {props.children}
                </a>
              )}
            >
              <BookmarkLinkIcon className="text-icon" />
              <span className="flex-1 truncate">{child.title}</span>
              <span className={MENU_HINT}>{domainOf(child.url)}</span>
            </DropdownMenuItem>
          ))
        )}
        {editable ? (
          <>
            <DropdownMenuSeparator />
            <ChannelMenuItem
              icon={<PlusSmallIcon />}
              label="Add a link"
              onClick={() => setSurfacesUi({ bookmarkDialog: { kind: "add" } })}
            />
            <ChannelMenuItem
              icon={<PencilIcon />}
              label="Edit folder"
              onClick={() =>
                setSurfacesUi({
                  bookmarkDialog: { kind: "edit", bookmark: node.bookmark },
                })
              }
            />
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const WWW = /^www\./;

const domainOf = (url: string | null) => {
  if (url === null || !URL.canParse(url)) {
    return null;
  }
  return new URL(url).hostname.replace(WWW, "");
};
