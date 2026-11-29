import type { Conversation } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { CanvasCommentThread } from "@avazal/schema/documents/canvas-comments";
import { useQuery } from "@tanstack/react-query";
import { useSurfacesBackend } from "@/chat/surfaces/surfaces-backend";
import { canvasCommentsQuery } from "@/documents/canvas/comments/canvas-comments-query";
import { useCommentsPane } from "@/documents/canvas/comments/use-comments-pane";
import type { TaskSourceKey } from "@/tasks/api/tasks-queries";

const NO_THREADS: readonly CanvasCommentThread[] = [];

export interface CanvasCommentsTarget {
  readonly conversation: Conversation;
  readonly key: TaskSourceKey;
}

export function useCanvasComments(target: CanvasCommentsTarget) {
  const backend = useSurfacesBackend();
  const query = useQuery(canvasCommentsQuery(backend, target.key));
  const { inline, pane, show } = useCommentsPane(target.key.fileId);
  const threads = query.data?.threads ?? NO_THREADS;
  return {
    target,
    threads,
    loading: query.isPending,
    failed: query.isError && query.data === undefined,
    retry: () => query.refetch(),
    inline,
    pane,
    activeId: pane?.view === "thread" ? pane.threadId : null,
    start: (block: string) => show({ view: "new", block }),
    open: (threadId: ExternalId) => show({ view: "thread", threadId }),
    showAll: () => show({ view: "all" }),
    toggle: () => show(pane === null ? { view: "all" } : null),
    close: () => show(null),
  };
}

export type CanvasComments = ReturnType<typeof useCanvasComments>;
