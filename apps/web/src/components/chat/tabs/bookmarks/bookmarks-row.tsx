import type { Bookmark } from "@avazal/schema/chat/surfaces";
import type { BookmarkNode } from "@/chat/saved/bookmark-cache";
import { AddBookmarkButton } from "@/components/chat/tabs/bookmarks/add-bookmark-button";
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
    <div className="no-scrollbar flex h-9 items-center gap-0.5 overflow-x-auto overflow-y-hidden pr-3 pl-4.5">
      <BookmarkItems editable={editable} nodes={links} onRemove={onRemove} />
      {links.length > 0 && folders.length > 0 ? (
        <span className="mx-1.5 h-3.5 w-px shrink-0 bg-border" />
      ) : null}
      <BookmarkItems editable={editable} nodes={folders} onRemove={onRemove} />
      {editable ? <AddBookmarkButton /> : null}
    </div>
  );
}
