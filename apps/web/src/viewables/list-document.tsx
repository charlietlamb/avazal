import type { Conversation } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import { CanvasTitle } from "@/components/chat/tabs/canvas/canvas-title";
import { TasksTab } from "@/panes/lazy-panes";

/* Paper W2 · A: the whole list as a document, its title over the round 4 table in a 1000px column. */
export function ListDocument({
  conversation,
  fileId,
  meta = null,
  title,
}: {
  readonly conversation: Conversation;
  readonly fileId: ExternalId;
  readonly meta?: string | null;
  readonly title: string;
}) {
  return (
    <div
      className="flex min-h-0 flex-1 flex-col items-center pt-10"
      data-design="list-document"
    >
      <div className="flex min-h-0 w-250 max-w-full flex-1 flex-col">
        <div className="flex flex-col gap-2 px-6 pb-4">
          <CanvasTitle>{title}</CanvasTitle>
          {meta === null ? null : (
            <p className="text-ink-muted text-label" data-list-meta="">
              {meta}
            </p>
          )}
        </div>
        <TasksTab conversation={conversation} fileId={fileId} />
      </div>
    </div>
  );
}
