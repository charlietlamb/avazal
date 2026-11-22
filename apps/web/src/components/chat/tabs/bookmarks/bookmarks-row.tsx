import type { Bookmark } from "@avazal/schema/chat/surfaces";
import { cn } from "@avazal/ui/lib/utils";
import type { BookmarkNode } from "@/chat/saved/bookmark-cache";
import { BOOKMARK_DIVIDER } from "@/components/chat/tabs/bookmarks/bookmark-chip";
import { BookmarkItems } from "@/components/chat/tabs/bookmarks/bookmark-items";

export function BookmarksRow({
  editable,
  nodes,
  onRemove,
}: {
  readonly editable: boolean;
  readonly nodes: readonly BookmarkNode[];
  readonly onRemove: (bookmark: Bookmark) => void;
}) {
  const links = nodes.filter((node) => node.bookmark.kind !== "folder");
  const folders = nodes.filter((node) => node.bookmark.kind === "folder");
  return (
    <div className="no-scrollbar flex min-w-0 items-center gap-1 overflow-x-auto overflow-y-hidden">
      <BookmarkItems editable={editable} nodes={links} onRemove={onRemove} />
      {links.length > 0 && folders.length > 0 ? (
        <span aria-hidden="true" className={cn(BOOKMARK_DIVIDER, "mx-1.5")} />
      ) : null}
      <BookmarkItems editable={editable} nodes={folders} onRemove={onRemove} />
    </div>
  );
}
