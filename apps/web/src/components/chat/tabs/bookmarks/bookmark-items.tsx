import type { Bookmark } from "@avazal/schema/chat/surfaces";
import { isPendingId } from "@/chat/composer/outbox/outbox";
import type { BookmarkNode } from "@/chat/saved/bookmark-cache";
import { BookmarkFolder } from "@/components/chat/tabs/bookmarks/bookmark-folder";
import { BookmarkLink } from "@/components/chat/tabs/bookmarks/bookmark-link";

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
      <BookmarkFolder editable={editable} key={node.bookmark.id} node={node} />
    ) : (
      <BookmarkLink
        bookmark={node.bookmark}
        editable={editable && !isPendingId(node.bookmark.id)}
        key={node.bookmark.id}
        onRemove={() => onRemove(node.bookmark)}
      />
    )
  );
}
