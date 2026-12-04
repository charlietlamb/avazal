import type { DocumentId } from "@avazal/schema/documents/documents";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { taskItemParam } from "@/chat/surfaces/task-item";
import { useOpenItemOnClick } from "@/panes/use-open-item";
import { documentWorkItemsQuery } from "@/tasks/api/work-documents";

export function DocumentRelatedTodos({ id }: { readonly id: DocumentId }) {
  const links = useQuery(documentWorkItemsQuery(id));
  const openInPane = useOpenItemOnClick();
  if (links.isError || !links.data?.length) {
    return null;
  }
  return (
    <section
      aria-label="Related todos"
      className="border-subtle border-b px-5 py-2"
    >
      <h2 className="font-medium text-ink-muted text-xs">Related todos</h2>
      <ul className="flex flex-wrap gap-x-4">
        {links.data.map(
          ({
            conversationId,
            listId,
            rowId,
            title,
            workspaceId,
            id: workId,
          }) => (
            <li key={workId}>
              <Link
                className="text-ink-body text-label hover:underline"
                onClick={openInPane({
                  conversationId,
                  fileId: listId,
                  itemId: rowId,
                  workspace: workspaceId,
                })}
                search={{
                  workspace: workspaceId,
                  conversation: conversationId,
                  item: taskItemParam({ fileId: listId, itemId: rowId }),
                  panel: `list:${listId}`,
                }}
                to="/w/chat"
              >
                {title || "Untitled todo"}
              </Link>
            </li>
          )
        )}
      </ul>
    </section>
  );
}
