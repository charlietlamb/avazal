import type { Bookmark } from "@avazal/schema/chat-surfaces";
import {
  ContextMenu,
  ContextMenuTrigger,
} from "@avazal/ui/components/context-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@avazal/ui/components/dropdown-menu";
import { cn } from "@avazal/ui/lib/utils";
import type { BookmarkNode } from "@/chat/bookmark-cache";
import { setSurfacesUi } from "@/chat/surfaces-ui";
import { ChannelMenuItem } from "@/components/chat/channels/channel-menu-item";
import { PencilIcon, TrashIcon } from "@/components/chat/chat-icons";
import {
  BookmarkLinkIcon,
  CaretDownIcon,
  FolderIcon,
} from "@/components/chat/surfaces/surface-icons";
import {
  FLOATING_MENU,
  MENU_ITEM,
  MENU_SEPARATOR,
} from "@/components/mail/floating-menu";

const BOOKMARK =
  "flex h-8 max-w-45 shrink-0 items-center gap-1.25 font-medium text-ink-muted text-xs outline-none hover:text-ink-secondary focus-visible:text-ink [&_svg]:shrink-0 [&_svg]:text-ink-faint";

function BookmarkLink({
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
      className={BOOKMARK}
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
      <DropdownMenuContent className={cn(FLOATING_MENU, "w-48 rounded-lg")}>
        <ChannelMenuItem
          icon={<PencilIcon />}
          label="Edit bookmark"
          onClick={() =>
            setSurfacesUi({ bookmarkDialog: { kind: "edit", bookmark } })
          }
        />
        <DropdownMenuSeparator className={cn(MENU_SEPARATOR, "my-1")} />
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

function BookmarkFolder({ node }: { readonly node: BookmarkNode }) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger className={BOOKMARK}>
        <FolderIcon />
        <span className="truncate">{node.bookmark.title}</span>
        <CaretDownIcon className="size-2.25" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className={cn(FLOATING_MENU, "w-56 rounded-lg")}>
        {node.children.length === 0 ? (
          <p className="flex h-7.5 items-center px-2 text-ink-subtle text-xs">
            This folder is empty
          </p>
        ) : (
          node.children.map((child) => (
            <DropdownMenuItem
              className={MENU_ITEM}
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
              <span className="truncate">{child.title}</span>
            </DropdownMenuItem>
          ))
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function BookmarkItems({
  editable,
  nodes,
  onRemove,
}: {
  readonly editable: boolean;
  readonly nodes: readonly BookmarkNode[];
  readonly onRemove: (bookmark: Bookmark) => void;
}) {
  return nodes.map((node) =>
    node.bookmark.kind === "folder" ? (
      <BookmarkFolder key={node.bookmark.id} node={node} />
    ) : (
      <BookmarkLink
        bookmark={node.bookmark}
        editable={editable && !node.bookmark.id.startsWith("pending:")}
        key={node.bookmark.id}
        onRemove={() => onRemove(node.bookmark)}
      />
    )
  );
}
